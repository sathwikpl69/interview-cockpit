import { describe, expect, it } from "vitest";
import raw from "./tech-intern.json";

// Every JavaScript solution of every coding task must give the outputs shown to the candidate.
describe("tech intern coding solutions", () => {
  for (const task of raw.tasks.filter((t) => t.kind === "coding")) {
    for (const s of task.solutions.filter((x) => x.language === "JavaScript")) {
      it(`${task.id} – ${s.approach}`, () => {
        for (const ex of task.examples) {
          const got = new Function(`${s.code}\nreturn ${ex.input};`)();
          expect(JSON.stringify(got)).toBe(JSON.stringify(JSON.parse(ex.output)));
        }
      });
    }
  }
});
