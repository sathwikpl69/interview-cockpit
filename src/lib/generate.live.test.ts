import { describe, expect, it } from "vitest";
import { generateTemplate } from "./generate";
import { candidatePack } from "./candidate-md";

// Real call to Gemini. Runs only when asked:  GEMINI_LIVE=1 npx vitest run src/lib/generate.live.test.ts
describe.runIf(process.env.GEMINI_LIVE === "1")("Gemini template generation (live)", () => {
  it("creates a valid template for a new role", async () => {
    const r = await generateTemplate({ role: "Data analyst intern, final-year students", details: "SQL, Excel, Python pandas, basic statistics", candidateKind: "student", minutes: 45 });
    if ("error" in r) throw new Error(r.error + "\n" + r.details.join("\n"));
    const t = r.template;
    expect(t.stages.reduce((n, s) => n + s.minutes, 0)).toBe(45);
    expect(t.tasks.some((k) => k.kind === "coding")).toBe(true);
    for (const k of t.tasks) expect(candidatePack(t, [k], "X")).toContain(k.title);
    console.log(JSON.stringify({ name: t.name, stages: t.stages.map((s) => `${s.name} ${s.minutes}`), criteria: t.criteria.length, questions: t.questions.length, tasks: t.tasks.map((k) => k.title) }, null, 1));
  }, 180_000);
});
