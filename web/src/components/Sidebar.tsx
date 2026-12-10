"use client";

import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Pipeline } from "./Pipeline";
import { Sparkline } from "./Sparkline";
import { ago, dur, num, pct } from "@/lib/format";
import { DEMO } from "@/lib/playback";
import { SERIES } from "@/lib/palette";
import type { Cell, Kpis, Resolution } from "@/lib/types";

function useNow(every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

/* ─────────────────────────────── overview ─────────────────────────────── */
interface Metric {
  key: string;
  label: string;
  value: (k: Kpis) => string;
  unit?: string;
  sub: (k: Kpis) => string;
  series: (k: Kpis) => number | null;
  fmt: (v: number) => string;
  color: string;
}

const METRICS: Metric[] = [
  { key: "avail", label: "Available drivers", value: (k) => num(k.drivers_available),
    sub: (k) => `${num(k.drivers_online)} online · ${num(k.drivers_busy)} on trips`,
    series: (k) => k.drivers_available, fmt: num, color: SERIES.supply },
  { key: "req", label: "Ride requests", value: (k) => num(k.requests_per_min), unit: "/min",
    sub: (k) => `${num(k.matched_per_min)} matched · ${pct(k.match_rate_5m)} rate`,
    series: (k) => k.requests_per_min, fmt: num, color: SERIES.demand },
  { key: "eta", label: "Avg. pickup estimate", value: (k) => dur(k.eta_mean_s),
    sub: (k) => `p90 ${dur(k.eta_p90_s)} · at match time`,
    series: (k) => k.eta_mean_s, fmt: dur, color: "var(--text-2)" },
  { key: "queue", label: "Ride stream backlog", value: (k) => num(k.queue_rides),
    sub: (k) => `${num(k.queue_pings)} GPS pings waiting`,
    series: (k) => k.queue_rides, fmt: num, color: "var(--text-2)" },
];

function Overview({ kpis, history }: { kpis: Kpis | null; history: Kpis[] }) {
  const times = history.map((h) => h.t);
  return (
    <section className="section">
      <div className="section__head">
        <h2>Overview</h2>
        <span className="muted">Last {DEMO ? 10 : 5} min</span>
      </div>
      <div className="metrics">
        {METRICS.map((m) => (
          <article key={m.key} className="metric">
            <div className="metric__text">
              <div className="metric__label">{m.label}</div>
              <div className="metric__value">
                {kpis ? m.value(kpis) : <span className="skeleton" />}
                {kpis && m.unit && <span className="metric__unit">{m.unit}</span>}
              </div>
              <div className="metric__sub">{kpis ? m.sub(kpis) : "Waiting for data"}</div>
            </div>
            <Sparkline values={history.map(m.series)} times={times} color={m.color} label={m.label} format={m.fmt} />
          </article>
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────────── integrity ─────────────────────────────── */
function Integrity({ kpis }: { kpis: Kpis | null }) {
  const now = useNow();
  const db = kpis?.double_bookings ?? 0;
  const broken = db > 0 || (kpis?.invariant_violations ?? 0) > 0;
  return (
    <section className="section">
      <div className="section__head">
        <h2>Integrity</h2>
        {kpis && (
          <span className={`badge ${broken ? "badge--bad" : "badge--good"}`}>
            {broken ? <AlertTriangle size={13} strokeWidth={2.25} /> : <CheckCircle2 size={13} strokeWidth={2.25} />}
            {broken ? "Violation" : "Healthy"}
          </span>
        )}
      </div>
      <div className={`integrity ${broken ? "integrity--bad" : ""}`}>
        <div className="integrity__num">{kpis ? db : "—"}</div>
        <div>
          <div className="integrity__label">Double-bookings</div>
          <div className="metric__sub">
            {broken ? `${kpis?.invariant_violations} invariant violations` : "Every driver holds at most one ride"}
          </div>
        </div>
      </div>
      <p className="footnote">
        {DEMO ? "Redis state audited every 10 s during the recording. "
          : <>Redis state audited every 10 s · last run {ago(kpis?.audited_at, now)}. </>}
        Claims are tested with 16 competing matcher processes.
      </p>
    </section>
  );
}

/* ─────────────────────────────── hex details ─────────────────────────────── */
function HexDetails({ cell, res, windowMin, onClose }: { cell: Cell; res: Resolution; windowMin: number; onClose: () => void }) {
  return (
    <section className="section">
      <div className="section__head">
        <h2>Hex details</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close hex details"><X size={16} /></button>
      </div>
      <code className="hexid">{cell[0]}</code>
      <dl className="kv">
        <div><dt><i style={{ background: SERIES.supply }} />Available drivers</dt><dd>{num(cell[1])}</dd></div>
        <div><dt><i style={{ background: SERIES.demand }} />Requests · {windowMin} min</dt><dd>{num(cell[2])}</dd></div>
        <div><dt>H3 resolution</dt><dd>{res}</dd></div>
      </dl>
    </section>
  );
}

/* ─────────────────────────────── sidebar ─────────────────────────────── */
export function Sidebar({ kpis, history, cell, res, windowMin, onClose, top }: {
  kpis: Kpis | null; history: Kpis[]; cell: Cell | null; res: Resolution; windowMin: number; onClose: () => void; top?: ReactNode;
}) {
  return (
    <aside className="sidebar" aria-label="Metrics">
      {top}
      {cell && <HexDetails cell={cell} res={res} windowMin={windowMin} onClose={onClose} />}
      <Overview kpis={kpis} history={history} />
      <Integrity kpis={kpis} />
      <Pipeline />
    </aside>
  );
}
