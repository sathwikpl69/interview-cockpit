import type { CandidateRow, InterviewRow } from "./db";

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** One interviewer's workload and how their scoring compares with the panel. Pure, so it is tested without a database. */
export function personStats(email: string, ivs: InterviewRow[], cands: CandidateRow[]) {
  const mine = ivs.filter((i) => i.interviewer_email === email);
  const done = mine.filter((i) => i.status === "done");
  const assigned = cands.filter((c) => c.assigned_to === email);
  const begun = new Set(mine.filter((i) => i.status !== "not_started").map((i) => i.candidate_id));
  const totals = done.flatMap((i) => (i.total == null ? [] : [i.total]));
  const minutes = done.flatMap((i) => (i.started_at && i.finished_at ? [(Date.parse(i.finished_at) - Date.parse(i.started_at)) / 60000] : []));
  // Panel gap: how far this person's total is from the other interviewers' average for the same candidate.
  const gaps = done.flatMap((i) => {
    const others = ivs.filter((o) => o.candidate_id === i.candidate_id && o.interviewer_email !== email && o.status === "done" && o.total != null).map((o) => o.total!);
    const m = mean(others);
    return m == null || i.total == null ? [] : [Math.abs(i.total - m)];
  });
  return {
    assigned: assigned.length,
    toDo: assigned.filter((c) => !begun.has(c.id)).length,
    inProgress: mine.filter((i) => i.status === "in_progress").length,
    done: done.length,
    avgTotal: mean(totals),
    proceedRate: done.length ? done.filter((i) => i.proceed).length / done.length : null,
    avgMinutes: mean(minutes),
    panelGap: mean(gaps),
    panelCount: gaps.length,
  };
}

/** Team-wide averages to compare one person against. */
export function teamStats(ivs: InterviewRow[]) {
  const done = ivs.filter((i) => i.status === "done");
  return {
    avgTotal: mean(done.flatMap((i) => (i.total == null ? [] : [i.total]))),
    proceedRate: done.length ? done.filter((i) => i.proceed).length / done.length : null,
  };
}
