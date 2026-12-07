import { describe, expect, it } from "vitest";
import { techIntern as t } from "./templates/tech-intern";
import { buildOverview } from "./overview";
import type { CandidateRow, InterviewRow, RoundRow } from "./db";

// Synthetic data only.
const round: RoundRow = { id: "r1", name: "Round 1", template_id: null, template_snapshot: t, created_at: "2026-12-01T00:00:00Z" };
const cand = (id: string, name: string): CandidateRow => ({ id, round_id: "r1", number: 1, name, fields: { kind: "student", name }, assigned_to: null });
const all = (v: number) => Object.fromEntries(t.criteria.map((c) => [c.id, v]));
const iv = (p: Partial<InterviewRow>): InterviewRow => ({
  id: crypto.randomUUID(), candidate_id: "c1", interviewer_email: "a@example.test", interviewer_name: "A", status: "not_started",
  ratings: {}, stage_notes: {}, notes: "", task_ids: [], current_stage: 0, total: null, proceed: null, started_at: null, finished_at: null,
  updated_at: "2026-12-05T10:00:00Z", ...p,
});
const now = new Date("2026-12-05T10:30:00Z");

describe("buildOverview", () => {
  it("lists running interviews with stage name, minutes in and how many criteria are rated", () => {
    const o = buildOverview([round], [cand("c1", "Asha")], [iv({ status: "in_progress", current_stage: 2, started_at: "2026-12-05T10:05:00Z", ratings: { A1: 4, A2: 3 } })], now);
    expect(o.live).toHaveLength(1);
    expect(o.live[0]).toMatchObject({ candidate: "Asha", round: "Round 1", stage: t.stages[2].name, minutesIn: 25, rated: 2, criteria: t.criteria.length });
  });

  it("moves an interview with no change for 3+ hours from live to unfinished", () => {
    const o = buildOverview([round], [cand("c1", "Asha")], [iv({ status: "in_progress", started_at: "2026-12-03T09:00:00Z", updated_at: "2026-12-03T09:20:00Z" })], now);
    expect(o.live).toHaveLength(0);
    expect(o.unfinished).toHaveLength(1);
    expect(o.unfinished[0]).toMatchObject({ candidate: "Asha", round: "Round 1" });
  });

  it("does not list not-started or finished interviews as live", () => {
    const o = buildOverview([round], [cand("c1", "Asha")], [iv({ status: "not_started" }), iv({ status: "done", interviewer_email: "b@example.test", ratings: all(4) })], now);
    expect(o.live).toHaveLength(0);
  });

  it("counts candidates, finished interviews and proceeds per round", () => {
    const o = buildOverview([round], [cand("c1", "Asha"), cand("c2", "Ravi")], [
      iv({ candidate_id: "c1", status: "done", ratings: all(4), finished_at: "2026-12-05T10:20:00Z" }),
      iv({ candidate_id: "c2", status: "done", ratings: all(2), finished_at: "2026-12-05T10:25:00Z" }),
    ], now);
    expect(o.rounds[0]).toMatchObject({ name: "Round 1", candidates: 2, done: 2, proceed: 1, discuss: 0 });
  });

  it("flags a candidate when two interviewers differ by 2 or more", () => {
    const o = buildOverview([round], [cand("c1", "Asha")], [
      iv({ status: "done", ratings: all(4) }),
      iv({ status: "done", interviewer_email: "b@example.test", ratings: { ...all(4), A1: 2 } }),
    ], now);
    expect(o.discuss).toEqual([expect.objectContaining({ candidate: "Asha", criteria: ["A1"] })]);
    expect(o.rounds[0].discuss).toBe(1);
  });

  it("shows the latest results newest first, at most 10", () => {
    const ivs = Array.from({ length: 12 }, (_, i) => iv({ candidate_id: "c1", interviewer_email: `p${i}@example.test`, status: "done", ratings: all(4),
      finished_at: `2026-12-05T10:${String(i).padStart(2, "0")}:00Z` }));
    const o = buildOverview([round], [cand("c1", "Asha")], ivs, now);
    expect(o.latest).toHaveLength(10);
    expect(o.latest[0].interviewer).toBe("A");
    expect(o.latest[0].finishedAt).toBe("2026-12-05T10:11:00Z");
    expect(o.latest[0]).toMatchObject({ total: 80, proceed: true });
  });

  it("ignores interviews whose candidate was deleted", () => {
    const o = buildOverview([round], [], [iv({ status: "in_progress", started_at: "2026-12-05T10:00:00Z" })], now);
    expect(o.live).toHaveLength(0);
  });
});
