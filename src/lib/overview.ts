import type { CandidateRow, InterviewRow, RoundRow } from "./db";
import { panelSummary, scoreInterview } from "./scoring";

export type Overview = ReturnType<typeof buildOverview>;

/** Everything the admin Overview shows, computed from plain rows so it can be tested without a database. */
export function buildOverview(rounds: RoundRow[], cands: CandidateRow[], ivs: InterviewRow[], now: Date) {
  const roundById = new Map(rounds.map((r) => [r.id, r]));
  const candById = new Map(cands.map((c) => [c.id, c]));
  // Drop interviews whose candidate or round is gone.
  const known = ivs.filter((i) => { const c = candById.get(i.candidate_id); return c && roundById.has(c.round_id); });
  const ctx = (i: InterviewRow) => { const c = candById.get(i.candidate_id)!; return { c, r: roundById.get(c.round_id)! }; };

  // An interview lasts about an hour; one with no change for 3 hours was left open, not running.
  const stale = (i: InterviewRow) => now.getTime() - new Date(i.updated_at).getTime() > 3 * 3600_000;
  const open = known.filter((i) => i.status === "in_progress");
  const unfinished = open.filter(stale).map((i) => { const { c, r } = ctx(i); return { id: i.id, candidate: c.name, round: r.name, interviewer: i.interviewer_name, interviewerEmail: i.interviewer_email, updatedAt: i.updated_at }; });
  const live = open.filter((i) => !stale(i)).map((i) => {
    const { c, r } = ctx(i), t = r.template_snapshot;
    return {
      id: i.id, candidate: c.name, round: r.name, interviewer: i.interviewer_name, interviewerEmail: i.interviewer_email,
      stage: t.stages[Math.min(i.current_stage, t.stages.length - 1)]?.name ?? "",
      minutesIn: i.started_at ? Math.max(0, Math.floor((now.getTime() - new Date(i.started_at).getTime()) / 60000)) : 0,
      rated: t.criteria.filter((k) => typeof i.ratings[k.id] === "number").length, criteria: t.criteria.length,
    };
  });

  const panels = cands.filter((c) => roundById.has(c.round_id)).map((c) => {
    const t = roundById.get(c.round_id)!.template_snapshot;
    const done = known.filter((i) => i.candidate_id === c.id && i.status === "done");
    return { c, done, panel: panelSummary(t, done.map((i) => i.ratings)) };
  });

  const roundStats = rounds.map((r) => {
    const mine = panels.filter((p) => p.c.round_id === r.id);
    return {
      id: r.id, name: r.name, candidates: mine.length,
      done: mine.reduce((n, p) => n + p.done.length, 0),
      proceed: mine.filter((p) => p.panel.interviewers > 0 && p.panel.proceed).length,
      discuss: mine.filter((p) => p.panel.discuss.length > 0).length,
    };
  });

  const discuss = panels.filter((p) => p.panel.discuss.length > 0)
    .map((p) => ({ candidateId: p.c.id, roundId: p.c.round_id, candidate: p.c.name, round: roundById.get(p.c.round_id)!.name, criteria: p.panel.discuss }));

  const latest = known.filter((i) => i.status === "done" && i.finished_at)
    .sort((a, b) => b.finished_at!.localeCompare(a.finished_at!)).slice(0, 10)
    .map((i) => {
      const { c, r } = ctx(i), s = scoreInterview(r.template_snapshot, i.ratings);
      return { id: i.id, candidate: c.name, round: r.name, interviewer: i.interviewer_name, interviewerEmail: i.interviewer_email, finishedAt: i.finished_at!, total: s.total, label: s.label, proceed: s.proceed };
    });

  return { live, unfinished, rounds: roundStats, discuss, latest };
}
