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

  it("with a topic quota: that many per topic, own project questions first, never someone else's", () => {
    // Synthetic template: 6 general questions per topic, plus one project question each for two candidates.
    const q = (id: string, topic: string, candidates: string[] = []) => ({ id, stage: "theory", criterion: "A1", question: id, answer: "a", topic, candidates });
    const general = ["JS", "SQL"].flatMap((tp) => Array.from({ length: 6 }, (_, i) => q(`${tp}${i}`, tp)));
    const t = { ...techIntern, stages: techIntern.stages.map((s) => (s.id === "theory" ? { ...s, topicQuota: { JS: 2, SQL: 2 } } : s)),
      questions: [...general, q("own-a", "SQL", ["1TEST001"]), q("own-b", "SQL", ["1TEST002"])] };
    const a = picksFor(t, "theory", round, 1, ["1TEST001", "Test A"]).questions.map((x) => x.id);
    expect(a.filter((id) => id.startsWith("JS"))).toHaveLength(2);
    expect(a.filter((id) => id.startsWith("SQL") || id.startsWith("own"))).toHaveLength(2);
    expect(a).toContain("own-a");
    expect(a).not.toContain("own-b");
    const b = picksFor(t, "theory", round, 2, ["1TEST002"]).questions.map((x) => x.id);
    expect(a.filter((id) => id.startsWith("JS") && b.includes(id))).toEqual([]); // neighbours get different general ones
  });
});
