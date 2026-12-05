"use client";
import { useCallback, useEffect, useRef, useState } from "react";

// Timer state lives in localStorage per interview, so a page refresh never loses time.
type T = { stage: number; stageMs: number; totalMs: number; runningSince: number | null; beeped: number[] };
const fresh = (stage = 0): T => ({ stage, stageMs: 0, totalMs: 0, runningSince: null, beeped: [] });

function beep() {
  try {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + 0.5);
  } catch { /* audio not allowed yet: the red clock is still visible */ }
}

// initialStage: where the interview is according to the database, used when this browser has no saved clock (another laptop, cleared storage).
export function useStageTimer(key: string, stageMinutes: number[], initialStage = 0) {
  const storageKey = `timer:${key}`;
  // This page only renders in the browser (behind sign-in), so reading localStorage here is safe.
  const [s, setS] = useState<T>(() => {
    try { const v = typeof window !== "undefined" && localStorage.getItem(storageKey); return v ? JSON.parse(v) : fresh(Math.min(initialStage, stageMinutes.length - 1)); } catch { return fresh(); }
  });
  const [now, setNow] = useState(() => Date.now());
  const put = useCallback((next: T) => { setS(next); localStorage.setItem(storageKey, JSON.stringify(next)); }, [storageKey]);
  const sRef = useRef(s);
  useEffect(() => { sRef.current = s; }, [s]);

  // Tick 4x a second; beep once when the current stage runs out.
  useEffect(() => {
    const i = setInterval(() => {
      const t = Date.now(), x = sRef.current;
      setNow(t);
      const left = stageMinutes[x.stage] * 60000 - (x.stageMs + (x.runningSince ? t - x.runningSince : 0));
      if (x.runningSince && left <= 0 && !x.beeped.includes(x.stage)) { beep(); put({ ...x, beeped: [...x.beeped, x.stage] }); }
    }, 250);
    return () => clearInterval(i);
  }, [put, stageMinutes]);

  const live = s.runningSince ? now - s.runningSince : 0;
  const stageLeft = stageMinutes[s.stage] * 60000 - (s.stageMs + live);
  const totalLeft = stageMinutes.reduce((a, b) => a + b, 0) * 60000 - (s.totalMs + live);

  const bank = (x: T): T => { const l = x.runningSince ? Date.now() - x.runningSince : 0; return { ...x, stageMs: x.stageMs + l, totalMs: x.totalMs + l, runningSince: x.runningSince ? Date.now() : null }; };

  return {
    stage: s.stage, running: !!s.runningSince, started: s.totalMs > 0 || !!s.runningSince, stageLeft, totalLeft,
    stageElapsed: s.stageMs + live,
    start: () => put({ ...s, runningSince: Date.now() }),
    pause: () => put({ ...bank(s), runningSince: null }),
    // Moving to another stage stops the clock; the interviewer presses Start when that stage really begins.
    // Unused minutes of a finished stage stay in "Interview left".
    goTo: (i: number) => { if (i >= 0 && i < stageMinutes.length) put({ ...bank(s), stage: i, stageMs: 0, runningSince: null }); },
    reset: () => put(fresh()),
  };
}

export const fmt = (ms: number) => {
  const neg = ms < 0, t = Math.floor(Math.abs(ms) / 1000);
  return `${neg ? "+" : ""}${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
