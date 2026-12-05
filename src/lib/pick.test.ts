import { describe, expect, it } from "vitest";
import { picksFor } from "./pick";
import { techIntern } from "./templates/tech-intern";

const round = "round-a";

describe("picksFor", () => {
  it("gives neighbours in the queue a different problem and build task", () => {
    for (const stage of ["coding", "ai"]) {
      for (let n = 1; n < 30; n++) expect(picksFor(techIntern, stage, round, n).task!.id).not.toBe(picksFor(techIntern, stage, round, n + 1).task!.id);
    }
  });

  it("gives neighbours no shared fundamentals question, and the stage's count", () => {
    for (let n = 1; n < 30; n++) {
      const a = picksFor(techIntern, "theory", round, n).questions, b = picksFor(techIntern, "theory", round, n + 1).questions;
      expect(a).toHaveLength(4);
      expect(a.filter((q) => b.includes(q))).toEqual([]);
    }
  });

  it("is the same on every call (a panel of two sees the same questions)", () => {
    expect(picksFor(techIntern, "theory", round, 7)).toEqual(picksFor(techIntern, "theory", round, 7));
  });

  it("shows every question when the stage has no per-candidate count", () => {
    expect(picksFor(techIntern, "intro", round, 3).questions).toHaveLength(techIntern.questions.filter((q) => q.stage === "intro").length);
  });
});
