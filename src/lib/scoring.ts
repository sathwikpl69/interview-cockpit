import type { Template } from "./template";

export type Ratings = Record<string, number | undefined | null>;

export type Score = {
  complete: boolean;
  total: number | null; // /100, one decimal
  label: "Strong yes" | "Yes" | "Hold" | "No" | null;
  proceed: boolean;
  reasons: string[]; // why the pass rule failed
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export const labelFor = (total: number): Score["label"] =>
  total >= 80 ? "Strong yes" : total >= 70 ? "Yes" : total >= 60 ? "Hold" : "No";

/**
 * Applies the template's pass rule to criterion values (one interviewer's ratings, or panel averages).
 * `anyOne` = someone on the panel gave a 1 somewhere.
 */
function applyRule(t: Template, vals: Record<string, number>, anyOne: boolean): Score {
  const total = round1(t.criteria.reduce((n, c) => n + (c.weight * vals[c.id]) / 5, 0));
  const r = t.passRule, reasons: string[] = [];
  if (total < r.minTotal) reasons.push(`Total ${total} is below ${r.minTotal}`);
  for (const m of r.minimums) if (vals[m.criterion] < m.min) reasons.push(`${m.criterion} is ${round1(vals[m.criterion])}, needs ${m.min}`);
  for (const a of r.averageMinimums) {
    const avg = a.criteria.reduce((n, c) => n + vals[c], 0) / a.criteria.length;
    if (avg < a.min) reasons.push(`${a.label} average is ${round1(avg)}, needs ${a.min}`);
  }
  if (r.noRatingOf1 && anyOne) reasons.push("A criterion was rated 1");
  return { complete: true, total, label: labelFor(total), proceed: reasons.length === 0, reasons };
}

const isRated = (v: unknown): v is number => typeof v === "number" && v >= 1 && v <= 5;

export function scoreInterview(t: Template, ratings: Ratings): Score {
  if (!t.criteria.every((c) => isRated(ratings[c.id])))
    return { complete: false, total: null, label: null, proceed: false, reasons: ["Not every criterion is rated yet"] };
  const vals = Object.fromEntries(t.criteria.map((c) => [c.id, ratings[c.id] as number]));
  return applyRule(t, vals, Object.values(vals).includes(1));
}

/** Combines several interviewers' ratings for one candidate, like the sheet's "Panel summary". */
export function panelSummary(t: Template, all: Ratings[]): Score & { discuss: string[]; interviewers: number } {
  const done = all.filter((r) => t.criteria.every((c) => isRated(r[c.id])));
  if (!done.length) return { ...scoreInterview(t, {}), discuss: [], interviewers: 0 };
  const avg = Object.fromEntries(t.criteria.map((c) => [c.id, done.reduce((n, r) => n + (r[c.id] as number), 0) / done.length]));
  const anyOne = done.some((r) => t.criteria.some((c) => r[c.id] === 1));
  // Gap of 2+ between interviewers on a criterion = talk before deciding.
  const discuss = t.criteria
    .filter((c) => { const v = done.map((r) => r[c.id] as number); return Math.max(...v) - Math.min(...v) >= 2; })
    .map((c) => c.id);
  return { ...applyRule(t, avg, anyOne), discuss, interviewers: done.length };
}

/** What is still empty before an interview can be finished: every criterion, every stage's notes and the overall notes. */
export function missingForFinish(t: Template, ratings: Ratings, stageNotes: Record<string, string>, notes: string): string[] {
  const unrated = t.criteria.filter((c) => !isRated(ratings[c.id])).map((c) => c.id);
  return [
    ...(unrated.length ? [`Rate ${unrated.join(", ")}`] : []),
    ...t.stages.filter((s) => !stageNotes[s.id]?.trim()).map((s) => `Notes for ${s.name}`),
    ...(notes.trim() ? [] : ["Overall notes"]),
  ];
}
