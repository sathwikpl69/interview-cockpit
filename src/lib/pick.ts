import type { Question, Task, Template } from "./template";

// Which questions and task each candidate gets. Students from one college wait together, so the
// candidate after you must not get your problem. Each stage's pool is shuffled once per round, then
// candidate #n takes the next slice of it: neighbours in the queue never share a task, and with
// questionsPerCandidate ≤ half the pool they share no question either.
// Same candidate → same picks on every device, so a panel of two sees the same questions.

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shuffled<T>(list: T[], seed: string): T[] {
  const a = [...list];
  let x = hash(seed) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x >>>= 0; // xorshift
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type Picks = { questions: Question[]; task: Task | null; poolSize: number };

/** `index` = the candidate's number in the round (falls back to a hash of their id). */
export function picksFor(t: Template, stageId: string, roundId: string, index: number): Picks {
  const stage = t.stages.find((s) => s.id === stageId);
  const qs = t.questions.filter((q) => q.stage === stageId);
  const tasks = t.tasks.filter((k) => k.stage === stageId);
  const task = tasks.length ? shuffled(tasks, `${roundId}:${stageId}:tasks`)[index % tasks.length] : null;
  const k = stage?.questionsPerCandidate ?? 0;
  if (!k || k >= qs.length) return { questions: qs, task, poolSize: qs.length };
  const pool = shuffled(qs, `${roundId}:${stageId}:questions`);
  const mine = new Set(Array.from({ length: k }, (_, i) => pool[(index * k + i) % pool.length]));
  return { questions: qs.filter((q) => mine.has(q)), task, poolSize: qs.length }; // keep the template's order
}

export const candidateIndex = (c: { id: string; number: number | null }) => c.number ?? hash(c.id);
