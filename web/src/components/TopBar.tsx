"use client";

import { clock } from "@/lib/format";
import type { Layer } from "@/lib/palette";
import type { Link, Resolution } from "@/lib/types";

const LAYERS: { id: Layer; label: string }[] = [
  { id: "supply", label: "Drivers" },
  { id: "demand", label: "Requests" },
];

export type View = "live" | "eval";

const RES_HINT: Record<Resolution, string> = { 9: "0.1 km²", 8: "0.7 km²" };

interface Props {
  /** static demo: the replay's NYC clock instead of the live indicator */
  replay?: string | null;
  view: View;
  onView: (v: View) => void;
  link: Link;
  t: number | null;
  layer: Layer;
  onLayer: (l: Layer) => void;
  res: Resolution;
  onRes: (r: Resolution) => void;
}

export function TopBar({ replay, view, onView, link, t, layer, onLayer, res, onRes }: Props) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand__mark" aria-hidden />
        <span className="brand__name">GridRoute</span>
        <span className="brand__sep" aria-hidden />
        <nav className="views" aria-label="View">
          {([["live", replay ? "Replay" : "Live"], ["eval", "Evaluation"]] as [View, string][]).map(([v, label]) => (
            <button key={v} className={view === v ? "is-active" : ""} aria-current={view === v ? "page" : undefined}
              onClick={() => onView(v)}>{label}</button>
          ))}
        </nav>
        <span className="chip">New York</span>
      </div>

      <nav className="tabs" role="tablist" aria-label="Map layer">
        {LAYERS.map((l) => (
          <button
            key={l.id}
            role="tab"
            aria-selected={layer === l.id}
            className={layer === l.id ? "is-active" : ""}
            onClick={() => onLayer(l.id)}
          >
            {l.label}
          </button>
        ))}
      </nav>

      <div className="topbar__right">
        <div className="res" role="radiogroup" aria-label="Hexagon size">
          <span className="res__label">H3 cell</span>
          {([9, 8] as Resolution[]).map((r) => (
            <button key={r} role="radio" aria-checked={res === r} className={res === r ? "is-active" : ""}
              onClick={() => onRes(r)} title={`H3 resolution ${r} · about ${RES_HINT[r]} per cell`}>
              res {r}
            </button>
          ))}
        </div>
        {replay ? (
          <div className="live live--replay">
            <span className="live__dot" aria-hidden />Replay
            <span className="live__clock">{replay} NYC</span>
          </div>
        ) : (
          <div className={`live live--${link}`} aria-live="polite">
            <span className="live__dot" aria-hidden />
            {link === "live" ? "Live" : link === "connecting" ? "Connecting" : "Reconnecting"}
            <span className="live__clock">{t ? clock(t) : "--:--:--"}</span>
          </div>
        )}
      </div>
    </header>
  );
}
