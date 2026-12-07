import { describe, expect, it } from "vitest";
import { candidatePack, packFileName } from "./candidate-md";
import { techIntern } from "./templates/tech-intern";

const coding = techIntern.tasks.find((t) => t.kind === "coding")!;
const build = techIntern.tasks.find((t) => t.kind === "build")!;
const md = candidatePack(techIntern, [coding, build], "Test Candidate");
const stageMin = (id: string) => techIntern.stages.find((s) => s.id === id)!.minutes;

describe("candidatePack", () => {
  it("puts every part in one file with the stage time, and the build task's sample data", () => {
    expect(md).toContain(`## Part 1 – ${coding.title}`);
    expect(md).toContain(`## Part 2 – ${build.title}`);
    expect(md).toContain(`| 1 | ${coding.title} | ${stageMin("coding")} minutes |`);
    expect(md).toContain(`| 2 | ${build.title} | ${stageMin("ai")} minutes |`);
    expect(md).toContain(build.data.split("\n")[1]);
  });

  it("never leaks solutions or look-for notes; only a coding problem shows its hints", () => {
    for (const task of techIntern.tasks) {
      const one = candidatePack(techIntern, [task], "X");
      for (const s of task.solutions) expect(one).not.toContain(s.code.split("\n").reduce((a, b) => (b.length > a.length ? b : a)));
      for (const h of task.hints) (task.kind === "coding" ? expect(one) : expect(one).not).toContain(h);
      for (const l of task.lookFor) expect(one).not.toContain(l);
      for (const f of task.followUps) expect(one).not.toContain(f);
      if (task.preview) expect(one).not.toContain("<!doctype html>");
    }
  });

  it("a single task file has the stage time and no contents table", () => {
    const one = candidatePack(techIntern, [coding], "Test Candidate");
    expect(one).toContain(`# ${coding.title} – Test Candidate`);
    expect(one).toContain(`**Time:** ${stageMin("coding")} minutes`);
    expect(one).not.toContain("| Part |");
  });

  it("writes examples the way the cockpit shows them", () => {
    const one = candidatePack(techIntern, [coding], "X");
    expect(one).toContain(["### Example 1", "", "```", `Input: ${coding.examples[0].input}`, `Output: ${coding.examples[0].output}`].join("\n"));
  });

  it("makes a safe file name", () => {
    expect(packFileName("Demo Asha K.")).toBe("interview-tasks-demo-asha-k.md");
    expect(packFileName("Demo Asha", "Move zeros to the end")).toBe("move-zeros-to-the-end-demo-asha.md");
    expect(packFileName("")).toBe("interview-tasks-candidate.md");
  });
});
