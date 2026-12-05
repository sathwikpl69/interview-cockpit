import { describe, expect, it } from "vitest";
import type { CandidateRow, InterviewRow } from "./db";
import { personStats, teamStats } from "./people";

const iv = (p: Partial<InterviewRow>): InterviewRow => ({
  id: Math.random().toString(), candidate_id: "c1", interviewer_email: "a@example.test", interviewer_name: "A", status: "done",
  ratings: {}, stage_notes: {}, notes: "", task_ids: [], current_stage: 0, total: null, proceed: null, started_at: null, finished_at: null, updated_at: "", ...p,
});
const cand = (id: string, assigned_to: string | null): CandidateRow => ({ id, round_id: "r", number: 1, name: id, fields: { kind: "student", name: id } as CandidateRow["fields"], assigned_to });

describe("personStats", () => {
  const ivs = [
    iv({ candidate_id: "c1", total: 80, proceed: true, started_at: "2026-12-05T10:00:00Z", finished_at: "2026-12-05T11:00:00Z" }),
    iv({ candidate_id: "c1", interviewer_email: "b@example.test", total: 60, proceed: false }),
    iv({ candidate_id: "c2", total: 50, proceed: false, started_at: "2026-12-05T12:00:00Z", finished_at: "2026-12-05T12:40:00Z" }),
    iv({ candidate_id: "c3", status: "in_progress" }),
  ];
  const cands = [cand("c1", "a@example.test"), cand("c2", "a@example.test"), cand("c3", "a@example.test"), cand("c4", "a@example.test"), cand("c5", "b@example.test")];

  it("counts workload, averages and the gap to the other panel member", () => {
    expect(personStats("a@example.test", ivs, cands)).toEqual({
      assigned: 4, toDo: 1, inProgress: 1, done: 2, avgTotal: 65, proceedRate: 0.5, avgMinutes: 50, panelGap: 20, panelCount: 1,
    });
  });

  it("has nulls, not NaN, for someone with no interviews", () => {
    const s = personStats("new@example.test", ivs, cands);
    expect([s.avgTotal, s.proceedRate, s.avgMinutes, s.panelGap]).toEqual([null, null, null, null]);
  });

  it("team averages use finished interviews only", () => {
    expect(teamStats(ivs)).toEqual({ avgTotal: 190 / 3, proceedRate: 1 / 3 });
  });
});
