"use client";

import { cellToParent } from "h3-js";
import { useEffect, useMemo, useRef, useState } from "react";

import type { Cell, HexSnapshot, Kpis, Match } from "./types";
import type { OpsState } from "./useOps";

/** Static demo build (Vercel): the dashboard plays a recorded replay instead of a live socket. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const MATCH_LOG = 40;

/** tools/export_demo.py index.json */
export interface Scenario {
  key: string;
  file: string;
  day: string;
  drivers: number;
  policy: string;
}

/** sim/playback.py (the fields the dashboard reads) */
interface Recording {
  meta: { day: string; start: string; window_s: number; speed: number };
  frame_sim_s: number;
  cells: string[];
  frames: { s: number; c: number[]; k: Omit<Kpis, "t" | "audited_at"> }[];
  matches: [number, number, number, number, string, string][];
}

export interface PlaybackControls {
  scenario: Scenario | null;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  speed: number;
  setSpeed: (s: number) => void;
  /** sim seconds since the window start */
  pos: number;
  seek: (s: number) => void;
  duration: number;
  /** "07:42" NYC */
  simClock: string;
}

/** The recording shown: batch matching on the ETA model, without repositioning. */
const SCENARIO = "off";

const pad = (n: number) => String(n).padStart(2, "0");

/** Wall-clock ms the dashboard formats as the sim's NYC time (it renders times in the browser's zone). */
function simMs(rec: Recording, s: number): number {
  const [h, m] = rec.meta.start.split(":").map(Number);
  const [y, mo, d] = rec.meta.day.split("-").map(Number);
  return new Date(y, mo - 1, d, h, m, 0).getTime() + s * 1000;
}

export function usePlayback(): OpsState & { playback: PlaybackControls } {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [rec, setRec] = useState<Recording | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(60);
  const [pos, setPos] = useState(15 * 60);                 // start after the cold-start quarter hour
  const [matches, setMatches] = useState<Match[]>([]);
  const lastPos = useRef(pos);

  useEffect(() => {
    let alive = true;
    fetch("demo/index.json").then((r) => r.json())
      .then((d: { scenarios: Scenario[] }) => alive && setScenario(d.scenarios.find((s) => s.key === SCENARIO) ?? null))
      .catch(() => {});
    fetch(`demo/${SCENARIO}.json`).then((r) => r.json())
      .then((d: Recording) => alive && setRec(d))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // the clock: 10 Hz is plenty (frames are 30 sim-s apart) and keeps re-renders cheap; loops at the end
  useEffect(() => {
    if (!playing || !rec) return;
    let t0 = performance.now();
    const timer = setInterval(() => {
      const t = performance.now();
      const dt = (t - t0) / 1000;
      t0 = t;
      setPos((p) => (p + dt * speed >= rec.meta.window_s ? 15 * 60 : p + dt * speed));
    }, 100);
    return () => clearInterval(timer);
  }, [playing, speed, rec]);

  // matches between the previous and the current position become live pulses / feed rows
  useEffect(() => {
    if (!rec) return;
    const prev = lastPos.current;
    lastPos.current = pos;
    if (pos < prev || pos - prev > 120) {                    // a seek or a loop: start the feed over
      setMatches([]);
      return;
    }
    const now = Date.now();
    const fresh = rec.matches.filter((m) => m[0] > prev && m[0] <= pos);
    if (!fresh.length) return;
    const add: Match[] = fresh.slice(-MATCH_LOG).reverse().map(([s, lat, lng, eta, driver, ride]) => ({
      driver_id: driver, ride_id: ride, pickup: [lat, lng], eta_s: eta, at: now, sim_at: simMs(rec, s),
    }));
    setMatches((ms) => [...add, ...ms].slice(0, MATCH_LOG));
  }, [pos, rec]);

  // per-cell parents, computed once per recording
  const parents = useMemo(() => rec?.cells.map((c) => cellToParent(c, 8)) ?? [], [rec]);

  const frameIdx = rec ? Math.max(0, Math.min(rec.frames.length - 1, Math.floor(pos / rec.frame_sim_s))) : -1;

  const hexes: HexSnapshot | null = useMemo(() => {
    if (!rec || frameIdx < 0) return null;
    const f = rec.frames[frameIdx];
    const r9: Cell[] = [];
    const r8 = new Map<string, [number, number]>();
        for (let i = 0; i < f.c.length; i += 3) {
      const [ci, s, d] = [f.c[i], f.c[i + 1], f.c[i + 2]];
      r9.push([rec.cells[ci], s, d]);
      const v = r8.get(parents[ci]) ?? [0, 0];
      r8.set(parents[ci], [v[0] + s, v[1] + d]);
    }
    const toCells = (m: Map<string, [number, number]>) => [...m].map(([c, [s, d]]) => [c, s, d] as Cell);
    // counted over 300 real seconds while recording, which is speed x as long on the replay clock
    return { t: simMs(rec, f.s), window_s: 300 * rec.meta.speed, res: { "9": r9, "8": toCells(r8) } };
  }, [rec, frameIdx, parents]);

  // Per-minute counts were taken per real minute while the replay ran at speed x: convert to replay minutes
  const history: Kpis[] = useMemo(() => {
    if (!rec || frameIdx < 0) return [];
    // the last 10 sim-minutes of KPI frames, the sparklines' window
    const from = Math.max(0, frameIdx - Math.round(600 / rec.frame_sim_s));
    const perMin = (n: number) => n / rec.meta.speed;
    return rec.frames.slice(from, frameIdx + 1).map((f) => ({
      ...f.k,
      requests_per_min: perMin(f.k.requests_per_min), matched_per_min: perMin(f.k.matched_per_min),
      completed_per_min: perMin(f.k.completed_per_min), unmatched_per_min: perMin(f.k.unmatched_per_min),
      t: simMs(rec, f.s), audited_at: simMs(rec, f.s),
    } as Kpis));
  }, [rec, frameIdx]);

  const simClock = rec ? (() => {
    const d = new Date(simMs(rec, pos));
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  })() : "--:--";

  return {
    link: "live", everConnected: true, hexes, kpis: history[history.length - 1] ?? null, history, matches,
    playback: {
      scenario, playing, setPlaying, speed, setSpeed,
      pos, seek: (s) => { setPos(s); setMatches([]); }, duration: rec?.meta.window_s ?? 0, simClock,
    },
  };
}
