/** The path of one ride, as workers/matcher.py runs it. */
const STEPS: [string, string][] = [
  ["Request", "FastAPI adds the ride to a Redis stream; matchers read it in 2 s batches."],
  ["H3 search", "Nearest free drivers from res-9 cells, best-first over rings 0–3."],
  ["Cost", "OSRM road time and distance feed the LightGBM ETA model."],
  ["Assign", "Hungarian algorithm minimises total pickup time across the batch."],
  ["Claim", "One Lua script checks and locks the driver atomically, then offers the ride."],
];

export function Pipeline() {
  return (
    <section className="section">
      <div className="section__head"><h2>How a ride is matched</h2></div>
      <ol className="steps">
        {STEPS.map(([title, body]) => (
          <li key={title}><b>{title}</b><span>{body}</span></li>
        ))}
      </ol>
    </section>
  );
}
