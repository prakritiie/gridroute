"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import type { HoverInfo } from "./HexMap";

import { Evaluation } from "./Evaluation";
import { ExplainPanel } from "./ExplainPanel";
import { Legend, Offline } from "./MapOverlays";
import { MatchFeed } from "./MatchFeed";
import { Sidebar } from "./Sidebar";
import { TopBar, type View } from "./TopBar";
import { num } from "@/lib/format";
import { domainMax, type Layer } from "@/lib/palette";
import type { Cell, Explain, Resolution } from "@/lib/types";
import { DEMO, usePlayback, type PlaybackControls } from "@/lib/playback";
import { GATEWAY_HTTP, GATEWAY_WS, useOps, type OpsState } from "@/lib/useOps";
import { PlaybackBar } from "./PlaybackBar";

// One build plays a recorded replay (static demo), the other follows the live gateway; same dashboard.
const useFeed: () => OpsState & { playback?: PlaybackControls } = DEMO ? usePlayback : useOps;

// deck.gl + MapLibre need the browser (WebGL), so the map never renders on the server
const HexMap = dynamic(() => import("./HexMap"), { ssr: false, loading: () => <div className="map-loading" /> });

export default function Dashboard() {
  const ops = useFeed();
  const [view, setView] = useState<View>("live");
  const [layer, setLayer] = useState<Layer>("supply");
  const [res, setRes] = useState<Resolution>(9);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [explainId, setExplainId] = useState<string | null>(null);
  const [explain, setExplain] = useState<{ id: string; data: Explain | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!explainId || DEMO) return;
    let alive = true;
    fetch(`${GATEWAY_HTTP}/rides/${explainId}/explain`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(r.status === 404
        ? "No explanation stored for this ride (older than an hour?)." : `Gateway error ${r.status}.`)))
      .then((data: Explain) => alive && setExplain({ id: explainId, data, error: null }))
      .catch((e) => alive && setExplain({ id: explainId, data: null, error: typeof e === "string" ? e : "Gateway unreachable." }));
    return () => { alive = false; };
  }, [explainId]);
  const shown = explain && explain.id === explainId ? explain : null;

  const cells: Cell[] = useMemo(() => ops.hexes?.res[String(res) as "9" | "8"] ?? [], [ops.hexes, res]);
  const selected = selectedId ? cells.find((c) => c[0] === selectedId) ?? [selectedId, 0, 0] as Cell : null;
  // Live values for the hovered hex; hidden once it's gone from the frame (e.g. after a resolution change)
  const hovered = hover ? cells.find((c) => c[0] === hover.id) : undefined;

  const windowMin = Math.round((ops.hexes?.window_s ?? 300) / 60);

  // Legend domain from the current frame, re-chosen only when the layer/res changes or values drift
  // out of range, so colours stay comparable from frame to frame.
  const [max, setMax] = useState({ key: "", value: 5 });
  const key = `${layer}:${res}`;
  const wanted = domainMax(cells.map((c) => (layer === "supply" ? c[1] : c[2])));
  if (max.key !== key || wanted > max.value * 1.5 || wanted < max.value / 3) {
    if (cells.length) setMax({ key, value: wanted });
  }

  const changeRes = (r: Resolution) => {
    setRes(r);
    setSelectedId(null);
    setHover(null);
  };

  return (
    <div className="app">
      <TopBar view={view} onView={setView} replay={ops.playback?.simClock ?? null} link={ops.link} t={ops.hexes?.t ?? null}
        layer={layer} res={res} onRes={changeRes}
        onLayer={(l) => { setLayer(l); setSelectedId(null); setHover(null); }} />

      {view === "eval" ? (
        <aside className="sidebar" aria-label="Evaluation"><Evaluation /></aside>
      ) : <Sidebar kpis={ops.kpis} history={ops.history} cell={selected} res={res} windowMin={windowMin} onClose={() => setSelectedId(null)}
        top={explainId ? <ExplainPanel explain={shown?.data ?? null} error={shown?.error ?? null}
          onClose={() => setExplainId(null)} /> : null} />}

      <main className="map" aria-label="Live map">
        <HexMap
          cells={cells}
          layer={layer}
          max={max.value}
          matches={ops.matches}
          selected={selectedId}
          onSelect={(c) => setSelectedId(c?.[0] ?? null)}
          onHover={setHover}
          focus={shown?.data?.pickup ?? null}
        />
        {hover && hovered && (
          <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
            <div className="tooltip__row"><span>Drivers</span><b>{num(hovered[1])}</b></div>
            <div className="tooltip__row"><span>Requests · {windowMin} min</span><b>{num(hovered[2])}</b></div>
          </div>
        )}
        <div className="map__legend">
          <Legend layer={layer} max={max.value} windowS={ops.hexes?.window_s ?? null} />
        </div>
        {ops.playback && <PlaybackBar p={ops.playback} />}
        {ops.link !== "live" && !ops.hexes && <Offline url={GATEWAY_WS} />}
      </main>

      {/* Match explanations need the running matcher, so replay rows are not clickable */}
      <MatchFeed matches={ops.matches} kpis={ops.kpis} replay={DEMO} selected={explainId}
        onSelect={(id) => { setExplainId(id); setView("live"); }} />
    </div>
  );
}
