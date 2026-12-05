import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { techIntern } from "./tech-intern";

// Every coding solution in the built-in template is run against the examples the candidate sees.
const coding = techIntern.tasks.filter((t) => t.kind === "coding");
const snake = (s: string) => s.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());

describe("built-in coding solutions", () => {
  for (const task of coding) {
    for (const s of task.solutions.filter((x) => x.language === "JavaScript")) {
      it(`${task.title} · ${s.approach} · JavaScript`, () => {
        for (const e of task.examples) {
          const got = new Function(`${s.code}\nreturn ${e.input};`)();
          expect(JSON.stringify(got), e.input).toBe(e.output);
        }
      });
    }
    for (const s of task.solutions.filter((x) => x.language === "Python")) {
      it(`${task.title} · ${s.approach} · Python`, () => {
        const calls = task.examples.map((e) => `print(json.dumps(${snake(e.input.split("(")[0])}(${e.input.slice(e.input.indexOf("(") + 1)}, separators=(",", ":")))`);
        const r = spawnSync("python", ["-I", "-c", `import json\n${s.code}\n${calls.join("\n")}`], { encoding: "utf8" });
        expect(r.stderr).toBe("");
        expect(r.stdout.trim().split(/\r?\n/)).toEqual(task.examples.map((e) => e.output));
      });
    }
  }

  it("build-task server code parses (JavaScript and Python)", () => {
    for (const s of techIntern.tasks.filter((t) => t.kind === "build").flatMap((t) => t.solutions)) {
      if (s.language.startsWith("JavaScript")) expect(() => new Function("require", s.code), s.language).not.toThrow();
      if (s.language.startsWith("Python")) {
        const r = spawnSync("python", ["-I", "-c", "import ast, sys; ast.parse(sys.stdin.read())"], { input: s.code, encoding: "utf8" });
        expect(r.stderr, s.language).toBe("");
      }
    }
  });

  it("every coding problem has brute force and better approaches in both languages", () => {
    for (const task of coding) {
      const approaches = new Set(task.solutions.map((s) => s.approach));
      expect(approaches.size, task.title).toBeGreaterThanOrEqual(2);
      for (const a of approaches) expect(task.solutions.filter((s) => s.approach === a).map((s) => s.language).sort(), `${task.title} ${a}`).toEqual(["JavaScript", "Python"]);
    }
  });
});
