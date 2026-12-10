# GridRoute

**Real-time ride dispatch on Uber's H3 hex grid, with FastAPI, Redis Streams and a LightGBM ETA model trained on
New York taxi trips.**

**[▶ Try the live demo](https://gridroute.vercel.app)**: a recorded morning rush hour, playable in the browser
with no install.

![GridRoute dispatch console replaying the 7 June 2016 morning peak](docs/img/hero.jpg)

- Simulated drivers (5,000 in the live stack) stream GPS pings into an H3-indexed Redis.
- Riders are matched in 2-second batches by the Hungarian algorithm on predicted pickup time.
- Every claim on a driver is one atomic Lua script, tested with 16 competing matcher processes.
- The LightGBM ETA model cuts mean error from 5.08 to 3.08 minutes (−39%) against the best OSRM-based baseline.

## How it works

```mermaid
flowchart LR
    D[Driver simulator] -- GPS pings --> G[FastAPI gateway]
    U[Rider requests] -- POST /rides --> G
    G -- pings stream --> I[Ingest worker]
    G -- rides stream --> M[Matcher]
    I -- move_driver.lua --> R[(Redis: H3 cells,<br/>drivers, rides)]
    M <-- ring search, claim_driver.lua --> R
    M -- road time + distance --> O[OSRM]
    M --- E[LightGBM ETA model]
    M -- offers via Redis Pub/Sub --> G
    G -- WebSocket offer --> D
    G -- WebSocket feed --> C[Next.js console]
```

- **Location index.** Each ping moves a driver between H3 res-9 cells (~0.1 km²) in one Lua script that checks a
  sequence number, so late or reordered pings never move a driver backwards. Nearby search walks rings 0–3
  best-first and stops using a distance bound, so it is exact within those rings.
- **Matching.** A worker reads ride requests from a Redis stream every 2 s. It scores each rider against nearby
  drivers using OSRM road time and distance as inputs to the ETA model, and solves the batch with the Hungarian
  algorithm (SciPy). A claimed driver gets an offer with a 15 s lease. Lapsed offers are re-queued and silent
  drivers are removed from search. If OSRM misses its 150 ms budget, a historical-speed baseline is used.
- **Learned ETA.** LightGBM on 17 features. One feature function (`core/features.py`) is shared by training and
  serving, so they cannot drift apart.

## ETA model

Trained on 1.2M trips from January–April 2016 (sampled from 67.0M cleaned trips), early stopping on May, tested
on 300,000 June trips it never saw. Mean absolute error in minutes:

| Estimator | All trips | Under 3 km |
|---|---|---|
| Straight line ÷ city speed | 6.69 | 3.61 |
| Raw OSRM duration | 7.37 | 5.39 |
| OSRM distance ÷ historical speed | 5.08 | 2.94 |
| **LightGBM** | **3.08** | **2.27** |

Trips under 3 km are the closest match to a pickup drive; the gain there is 23%. Details and limits:
[model card](docs/model_card_eta.md).

## Dispatch results

Tuesday 7 June 2016, 07:00–09:00, 20% of real requests, 1,600 simulated drivers, mean of three seeds. Pickup time
is the simulated drive time (OSRM road time × measured June congestion).

| Row | Matching | Cost | Pickup mean | Riders unserved | Empty km / driver-h |
|---|---|---|---|---|---|
| R0 | Greedy | Straight-line distance | 4:49 | 13.98% | 1.77 |
| R1 | Greedy | ETA model | 4:45 | 12.67% | 1.75 |
| R2 | Batch (Hungarian) | Straight-line distance | 4:25 | 14.12% | 1.62 |
| R3 | Batch | ETA model | 4:19 | 13.45% | 1.59 |

Batching is the larger win for pickup time. The ETA model mostly improves the accuracy of the pickup estimate
(1:22 error in R3 against 2:41 in R2). Seed spreads and latency: [docs/results.md](docs/results.md).

## What is tested

| Claim | Evidence |
|---|---|
| No driver is double-booked | 16 matcher processes race for the same drivers and none is claimed twice. A naive check-then-set version double-books under the same harness. The live stack also audits Redis every 10 s. |
| Location state stays consistent | Reordered pings are rejected; each fresh, available driver is in exactly one cell |
| Nearby lookup is correct | Ring search top-5 matches brute force; without the distance bound it does not |
| Lost offers and silent drivers recover | Rides are re-queued and stale drivers leave search |

[Benchmarks](docs/benchmarks.md) compare the H3 index with Redis GEO and PostGIS from 1k to 100k drivers. H3 was
the fastest writer (24–38k updates/s) and beat Redis GEO's median lookup at 100k (4.6 ms). PostGIS was fastest for
lookups at 10k and above, and was the only one to sustain 500 requests/s at 100k.

## The console

![Evaluation view: ETA error against baselines and dispatch replay results](docs/img/evaluation.jpg)

- **Live.** Drivers or requests per H3 hex (resolution 9 or 8), KPIs and the audit. With the stack running, click
  any match to see why that driver won. The hosted demo is a recording, so this needs the stack.
- **Evaluation.** The ETA and dispatch results above.

## Run it

```bash
docker compose up -d --build        # Redis, gateway :8000, workers, OSRM, 5k simulated drivers, Prometheus :9090, Grafana :3001
cd web && npm install && npm run dev  # console on :3000
```

Trained models are not in git. Until one is published (`python -m ml.publish`), the matcher falls back to
straight-line distance.

Tests (need Redis: `docker compose up -d redis`):

```bash
pip install -e ".[dev]"
pytest                              # 150+ tests, including a 16-process race for double-booking
```

<details>
<summary>Reproduce the data, models and results</summary>

```bash
export GRIDROUTE_DATA_DIR=/path/outside/synced/folders     # ~2.5 GB
python -m data.download && python -m data.clean            # NYC Open Data 2016 Jan–Jun: 69.4M → 67.0M trips
python -m ml.precompute                                    # OSRM features for the ETA model
docker compose --profile ml run --rm train python3 -m ml.eta_train      # GPU (CUDA); CPU fallback without one
python -m ml.publish
docker compose stop sim riders                             # replays need the city to themselves
python -m sim.replay --policy batch-eta --reset --seed 1                # one row, one seed (~15 min)
python -m eval.report --write docs/results.md
```

Static demo: [docs/demo.md](docs/demo.md). Full design: [docs/implementation.md](docs/implementation.md).
</details>

## Stack

Python 3.12, FastAPI, Redis 7 (Lua, Streams, Pub/Sub), H3, OSRM, LightGBM (CUDA), SciPy, DuckDB, Parquet, Docker
Compose, Prometheus, Grafana, k6, PostGIS (benchmark baseline), Next.js 16, React 19, TypeScript, deck.gl,
MapLibre, Vercel, GitHub Actions.

## Repository

| Path | What |
|---|---|
| [core/](core) | Lua scripts, search, features, ETA serving |
| [gateway/](gateway) | FastAPI: driver and ops WebSockets, rides, metrics |
| [workers/](workers) | ingest, matcher, reaper, aggregator, recorder |
| [sim/](sim) | street-following driver simulator, real-demand replay, playback capture |
| [ml/](ml) | GPU training, evaluation against baselines, model registry |
| [data/](data) | download, cleaning, data card, congestion factors |
| [eval/](eval), [bench/](bench) | results report; H3 vs Redis GEO vs PostGIS benchmarks |
| [web/](web) | the console (live, evaluation) and the static demo build |
| [docs/](docs) | design, results, benchmarks, data and model cards |

The repository also holds experimental code (demand forecasting, driver repositioning, a replay queue and fault
injection) that the console and the results above do not use.

Trip data: NYC Taxi & Limousine Commission 2016 Yellow Taxi Trip Data via NYC Open Data
([data card](docs/data_card.md)). Map data © OpenStreetMap contributors, basemap © CARTO.
