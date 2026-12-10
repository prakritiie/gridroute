// Recorded results, not live values. Sources: docs/model_card_eta.md (ml.evaluate) and docs/results.md
// (eval.report). Update these tables when either file is regenerated.

const ETA = [
  { name: "Straight line ÷ city speed", all: 6.69, short: 3.61 },
  { name: "Raw OSRM duration", all: 7.37, short: 5.39 },
  { name: "OSRM distance ÷ historical speed", all: 5.08, short: 2.94 },
  { name: "LightGBM", all: 3.08, short: 2.27, model: true },
];

const DISPATCH = [
  { row: "R0", name: "Greedy · distance", pickup: "4:49", unserved: "13.98%" },
  { row: "R1", name: "Greedy · ETA model", pickup: "4:45", unserved: "12.67%" },
  { row: "R2", name: "Batch · distance", pickup: "4:25", unserved: "14.12%" },
  { row: "R3", name: "Batch · ETA model", pickup: "4:19", unserved: "13.45%" },
];

export function Evaluation() {
  return (
    <>
      <section className="section">
        <div className="section__head">
          <h2>ETA model</h2>
          <span className="muted">Mean error, minutes</span>
        </div>
        <table className="table table--static">
          <thead><tr><th>Estimator</th><th>All trips</th><th>&lt; 3 km</th></tr></thead>
          <tbody>
            {ETA.map((e) => (
              <tr key={e.name} className={e.model ? "is-chosen" : ""}>
                <td>{e.name}</td><td>{e.all.toFixed(2)}</td><td>{e.short.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="footnote">
          39% lower error than the best OSRM-based baseline on all trips, 23% lower on trips under 3 km
          (the closest match to a pickup drive).
        </p>
        <dl className="kv">
          <div><dt>Train · Jan–Apr 2016</dt><dd>1.2M trips</dd></div>
          <div><dt>Early stopping · May</dt><dd>200k trips</dd></div>
          <div><dt>Held-out test · June</dt><dd>300k trips</dd></div>
          <div><dt>Features</dt><dd>17</dd></div>
        </dl>
        <p className="footnote">
          Sampled from 67.0M cleaned NYC yellow-taxi trips. Training and the matcher build features with the
          same function, <code>core/features.py</code>.
        </p>
      </section>
      <section className="section">
        <div className="section__head">
          <h2>Dispatch replays</h2>
          <span className="muted">Mean of 3 seeds</span>
        </div>
        <table className="table table--static">
          <thead><tr><th>Matching · cost</th><th>Pickup</th><th>Unserved</th></tr></thead>
          <tbody>
            {DISPATCH.map((d) => (
              <tr key={d.row}>
                <td><b className="rowtag">{d.row}</b>{d.name}</td><td>{d.pickup}</td><td>{d.unserved}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="footnote">
          Tue 7 June 2016, 07:00–09:00: 20% of real requests, 1,600 simulated drivers. Pickup is the simulated
          drive time (OSRM × June congestion).
        </p>
      </section>
    </>
  );
}
