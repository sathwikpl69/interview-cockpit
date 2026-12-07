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

/** `index` = the candidate's number in the round (falls back to a hash of their id); `who` = their USN and name, for questions written for them. */
export function picksFor(t: Template, stageId: string, roundId: string, index: number, who: string[] = []): Picks {
  const stage = t.stages.find((s) => s.id === stageId);
  const me = new Set(who.filter(Boolean).map((w) => w.trim().toLowerCase()));
  // Questions written for one candidate (about their project) are never shown to anyone else.
  const qs = t.questions.filter((q) => q.stage === stageId && (!q.candidates.length || q.candidates.some((c) => me.has(c.trim().toLowerCase()))));
  const tasks = t.tasks.filter((k) => k.stage === stageId);
  const task = tasks.length ? shuffled(tasks, `${roundId}:${stageId}:tasks`)[index % tasks.length] : null;
  const quota = Object.entries(stage?.topicQuota ?? {});
  if (quota.length) {
    // Per topic: this candidate's own questions first, then a slice of the shuffled general pool, as below.
    const mine = new Set<Question>();
    for (const [topic, n] of quota) {
      const own = qs.filter((q) => q.topic === topic && q.candidates.length);
      const pool = shuffled(qs.filter((q) => q.topic === topic && !q.candidates.length), `${roundId}:${stageId}:${topic}`);
      own.slice(0, n).forEach((q) => mine.add(q));
      const k = n - Math.min(n, own.length);
      for (let i = 0; i < k && i < pool.length; i++) mine.add(pool[(index * k + i) % pool.length]);
    }
    const order = quota.map(([topic]) => topic); // grouped by topic, in the quota's order
    const list = qs.filter((q) => mine.has(q)).sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
    return { questions: list, task, poolSize: qs.length };
  }
  const k = stage?.questionsPerCandidate ?? 0;
  if (!k || k >= qs.length) return { questions: qs, task, poolSize: qs.length };
  const pool = shuffled(qs, `${roundId}:${stageId}:questions`);
  const mine = new Set(Array.from({ length: k }, (_, i) => pool[(index * k + i) % pool.length]));
  return { questions: qs.filter((q) => mine.has(q)), task, poolSize: qs.length }; // keep the template's order
}

export const candidateIndex = (c: { id: string; number: number | null }) => c.number ?? hash(c.id);
