"use client";

import { clock, dur, num, shortId } from "@/lib/format";
import type { Kpis, Match } from "@/lib/types";

export function MatchFeed({ matches, kpis, replay, selected, onSelect }: {
  matches: Match[]; kpis: Kpis | null; replay: boolean; selected: string | null; onSelect: (rideId: string) => void;
}) {
  return (
    <aside className="feed" aria-label="Matches">
      <div className="section__head feed__head">
        <h2>Matches</h2>
        <span className="muted">{kpis ? `${num(kpis.matched_per_min)} / min` : ""}</span>
      </div>
      <p className="feed__note muted">
        {replay ? "Pickup estimate per match. The per-driver breakdown needs the live stack."
          : "Click a match to see why that driver was chosen."}
      </p>
      {matches.length === 0 ? (
        <div className="empty">
          <p>No matches yet</p>
          <span className="muted">New assignments appear here the moment a driver is claimed.</span>
        </div>
      ) : (
        <ol className="feed__list">
          {matches.map((m, i) => (
            <li key={`${m.ride_id}-${m.at}`}
              className={`feed__row ${i === 0 ? "is-new" : ""} ${selected === m.ride_id ? "is-selected" : ""}`}
              {...(replay ? {} : {
                tabIndex: 0, role: "button", "aria-label": `Explain match ${m.ride_id.slice(0, 6)}`,
                onClick: () => onSelect(m.ride_id),
                onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onSelect(m.ride_id),
              })}>
              <div className="feed__line">
                <code className="feed__ride">{shortId(m.ride_id)}</code>
                <span className="feed__eta">{dur(m.eta_s)}</span>
              </div>
              <div className="feed__line feed__meta">
                <span>Driver {m.driver_id.toUpperCase()}</span>
                <time>{clock(m.sim_at ?? m.at)}</time>
              </div>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
