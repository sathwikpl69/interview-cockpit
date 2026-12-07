import { describe, expect, it } from "vitest";
import { moveStage } from "./use-stage-timer";

const min = 60000, t0 = 1_700_000_000_000; // a real clock time (0 would read as "not running")
describe("moveStage", () => {
  it("keeps a stage's used time when you leave it and come back", () => {
    // Stage 1 ran 7 minutes, then Next stage; stage 2 ran 2 minutes, then Previous.
    let s: Parameters<typeof moveStage>[0] = { stage: 0, stageMs: 0, totalMs: 0, runningSince: t0, beeped: [] };
    s = moveStage(s, 1, t0 + 7 * min);
    expect(s.stageMs).toBe(0);
    s = moveStage({ ...s, runningSince: t0 + 10 * min }, 0, t0 + 12 * min);
    expect(s.stage).toBe(0);
    expect(s.stageMs).toBe(7 * min); // 5 of 12 minutes left, not a fresh 12
    expect(s.totalMs).toBe(9 * min);
    expect(s.runningSince).toBeNull();
    expect(moveStage(s, 1, t0 + 12 * min).stageMs).toBe(2 * min);
  });

  it("works on a clock saved before per-stage time existed", () => {
    const old = { stage: 2, stageMs: 3 * min, totalMs: 20 * min, runningSince: null, beeped: [] };
    expect(moveStage(old, 1, 0)).toMatchObject({ stage: 1, stageMs: 0, spent: { 2: 3 * min } });
  });
});
