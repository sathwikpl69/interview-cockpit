import { z } from "zod";

// One interview template = everything needed to run an interview for one role.
// Stored as JSON in the database, validated with this schema on every save, AI result and import.

export const criterionSchema = z.object({
  id: z.string().min(1).max(8),
  name: z.string().min(1),
  group: z.string().min(1), // e.g. "Technical", "Business"
  weight: z.number().positive(),
  poor: z.string().default(""), // what a 1 looks like
  good: z.string().default(""), // what a 3 looks like
  excellent: z.string().default(""), // what a 5 looks like
});

export const stageSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  minutes: z.number().int().positive().max(180),
  criteria: z.array(z.string()).default([]),
  guide: z.array(z.string()).default([]),
  // Each candidate gets this many questions from the stage's pool, different from the candidates next to them. 0 = show all.
  questionsPerCandidate: z.number().int().min(0).default(0),
  // Or per topic, e.g. { JS: 2, Python: 2, Web: 3, SQL: 2 }: that many of each topic per candidate (used instead of questionsPerCandidate).
  topicQuota: z.record(z.string(), z.number().int().min(0)).default({}),
});

export const questionSchema = z.object({
  id: z.string().min(1),
  stage: z.string().min(1),
  criterion: z.string().min(1),
  question: z.string().min(1),
  answer: z.string().min(1),
  topic: z.string().default(""), // e.g. JS, Python, Web, SQL (see the stage's topicQuota)
  // Only for these candidates (USN or name), e.g. a question about their own project. Empty = anyone.
  candidates: z.array(z.string()).default([]),
});

export const taskSchema = z.object({
  id: z.string().min(1),
  stage: z.string().min(1),
  kind: z.enum(["coding", "build"]), // coding = no AI, short problem; build = AI tools allowed
  title: z.string().min(1),
  minutes: z.number().int().positive().max(180),
  rules: z.string().default(""), // shown to the candidate
  brief: z.string().min(1), // shown to the candidate
  examples: z.array(z.object({ input: z.string(), output: z.string(), explanation: z.string().default("") })).default([]),
  constraints: z.array(z.string()).default([]), // shown to the candidate, LeetCode style
  data: z.string().default(""), // sample data for the candidate (shown to them)
  lookFor: z.array(z.string()).default([]), // interviewer only
  hints: z.array(z.string()).default([]), // in the app and at the end of the candidate's file
  followUps: z.array(z.string()).default([]), // interviewer only
  // interviewer only; one entry per approach and language, e.g. approach "1. Brute force – O(n²)" in Python and in JavaScript
  // run = example calls to add under the code, output = what running code + run prints (from really running it)
  solutions: z.array(z.object({ language: z.string(), code: z.string(), approach: z.string().default(""), explain: z.string().default(""), run: z.string().default(""), output: z.string().default("") })).default([]),
  // interviewer only; a static HTML page showing what a finished build looks like (rendered sandboxed, no scripts)
  preview: z.string().default(""),
});

export const templateSchema = z
  .object({
    name: z.string().min(1),
    role: z.string().min(1),
    candidateKind: z.enum(["student", "experienced"]),
    summary: z.string().default(""),
    stages: z.array(stageSchema).min(1),
    criteria: z.array(criterionSchema).min(1),
    passRule: z.object({
      minTotal: z.number().min(0).max(100),
      minimums: z.array(z.object({ criterion: z.string(), min: z.number().min(1).max(5) })).default([]),
      averageMinimums: z
        .array(z.object({ label: z.string(), criteria: z.array(z.string()).min(1), min: z.number().min(1).max(5) }))
        .default([]),
      noRatingOf1: z.boolean().default(true),
    }),
    questions: z.array(questionSchema).default([]),
    tasks: z.array(taskSchema).default([]),
  })
  .superRefine((t, ctx) => {
    const total = t.criteria.reduce((n, c) => n + c.weight, 0);
    if (Math.abs(total - 100) > 0.001) ctx.addIssue({ code: "custom", message: `Criteria weights must add up to 100 (now ${total}).`, path: ["criteria"] });
    const crit = new Set(t.criteria.map((c) => c.id));
    const stages = new Set(t.stages.map((s) => s.id));
    if (crit.size !== t.criteria.length) ctx.addIssue({ code: "custom", message: "Two criteria share the same id.", path: ["criteria"] });
    if (stages.size !== t.stages.length) ctx.addIssue({ code: "custom", message: "Two stages share the same id.", path: ["stages"] });
    const refs: [string, string, (string | number)[]][] = [
      ...t.stages.flatMap((s, i) => s.criteria.map((c) => ["criterion", c, ["stages", i]] as [string, string, (string | number)[]])),
      ...t.questions.map((q, i) => ["criterion", q.criterion, ["questions", i]] as [string, string, (string | number)[]]),
      ...t.passRule.minimums.map((m) => ["criterion", m.criterion, ["passRule"]] as [string, string, (string | number)[]]),
      ...t.passRule.averageMinimums.flatMap((a) => a.criteria.map((c) => ["criterion", c, ["passRule"]] as [string, string, (string | number)[]])),
      ...t.questions.map((q, i) => ["stage", q.stage, ["questions", i]] as [string, string, (string | number)[]]),
      ...t.tasks.map((k, i) => ["stage", k.stage, ["tasks", i]] as [string, string, (string | number)[]]),
    ];
    for (const [kind, id, path] of refs) {
      if (!(kind === "criterion" ? crit : stages).has(id)) ctx.addIssue({ code: "custom", message: `Unknown ${kind} "${id}".`, path });
    }
  });

export type Template = z.infer<typeof templateSchema>;
export type Criterion = z.infer<typeof criterionSchema>;
export type Stage = z.infer<typeof stageSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Task = z.infer<typeof taskSchema>;

export const totalMinutes = (t: Template) => t.stages.reduce((n, s) => n + s.minutes, 0);

/** Readable list of problems, or null when valid. */
export function validateTemplate(input: unknown): { ok: true; template: Template } | { ok: false; errors: string[] } {
  const r = templateSchema.safeParse(input);
  if (r.success) return { ok: true, template: r.data };
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join(".") || "template"}: ${i.message}`) };
}
