import { describe, expect, it } from "vitest";
import { scoreInterview, panelSummary } from "./scoring";
import { techIntern } from "./templates/tech-intern";

// Ratings from the grading sheet's EXAMPLE rows.
const ratingsA = { A1: 4, A2: 4, A3: 3, A4: 4, A5: 5, B1: 3, B2: 3, C1: 4, C2: 4, D1: 4 };

describe("scoreInterview", () => {
  it("matches the grading sheet total for the example row (76)", () => {
    const s = scoreInterview(techIntern, ratingsA);
    expect(s.complete).toBe(true);
    expect(s.total).toBe(76);
    expect(s.label).toBe("Yes");
    expect(s.proceed).toBe(true);
  });

  it("is incomplete until every criterion is rated", () => {
    const s = scoreInterview(techIntern, { ...ratingsA, D1: undefined });
    expect(s.complete).toBe(false);
    expect(s.proceed).toBe(false);
    expect(s.total).toBeNull();
  });

  it("fails the rule when live coding is below 3 even with a high total", () => {
    const s = scoreInterview(techIntern, { A1: 5, A2: 2, A3: 5, A4: 5, A5: 5, B1: 5, B2: 5, C1: 5, C2: 5, D1: 5 });
    expect(s.total).toBe(91);
    expect(s.proceed).toBe(false);
    expect(s.reasons.join(" ")).toMatch(/A2/);
  });

  it("fails the rule on any rating of 1", () => {
    const s = scoreInterview(techIntern, { ...ratingsA, B2: 1, D1: 5 });
    expect(s.proceed).toBe(false);
    expect(s.reasons.join(" ")).toMatch(/1/);
  });

  it("fails when the communication average is below 3", () => {
    const s = scoreInterview(techIntern, { A1: 5, A2: 5, A3: 5, A4: 5, A5: 5, B1: 5, B2: 5, C1: 2, C2: 3, D1: 5 });
    expect(s.total).toBeGreaterThanOrEqual(70);
    expect(s.proceed).toBe(false);
  });

  it("labels by total: 80 Strong yes, 60 Hold, 59 No", () => {
    const all = (n: number) => Object.fromEntries(techIntern.criteria.map((c) => [c.id, n]));
    expect(scoreInterview(techIntern, all(4)).label).toBe("Strong yes"); // 80
    expect(scoreInterview(techIntern, all(3)).label).toBe("Hold"); // 60
    expect(scoreInterview(techIntern, { ...all(3), C1: 2 }).label).toBe("No"); // 57
  });
});

describe("panelSummary", () => {
  it("example A: 76 and 72 average to 74, proceed, nothing to discuss", () => {
    const ratingsB = { A1: 4, A2: 3, A3: 3, A4: 4, A5: 4, B1: 3, B2: 4, C1: 4, C2: 3, D1: 4 };
    const p = panelSummary(techIntern, [ratingsA, ratingsB]);
    expect(p.total).toBe(74);
    expect(p.proceed).toBe(true);
    expect(p.discuss).toEqual([]);
  });

  it("example B: 68.5, comms 2.75, not proceed, A1 flagged for discussion", () => {
    const s = { A1: 5, A2: 5, A3: 4, A4: 5, A5: 3, B1: 2, B2: 2, C1: 3, C2: 3, D1: 4 };
    const d = { A1: 3, A2: 4, A3: 4, A4: 5, A5: 3, B1: 2, B2: 2, C1: 3, C2: 2, D1: 4 };
    const p = panelSummary(techIntern, [s, d]);
    expect(p.total).toBe(68.5);
    expect(p.proceed).toBe(false);
    expect(p.discuss).toEqual(["A1"]);
  });

  it("one interviewer: the panel result is that interviewer's own score", () => {
    expect(panelSummary(techIntern, [ratingsA]).total).toBe(76);
  });
});

describe("missingForFinish", () => {
  it("lists every empty score, stage note and the overall note, and nothing once all are written", async () => {
    const { missingForFinish } = await import("./scoring");
    const tpl = { criteria: [{ id: "A1" }, { id: "A2" }], stages: [{ id: "s1", name: "Intro" }, { id: "s2", name: "Coding" }] } as unknown as Parameters<typeof missingForFinish>[0];
    expect(missingForFinish(tpl, { A1: 3 }, { s1: "ok", s2: "  " }, "")).toEqual(["Rate A2", "Notes for Coding", "Overall notes"]);
    expect(missingForFinish(tpl, { A1: 3, A2: 4 }, { s1: "ok", s2: "fine" }, "good")).toEqual([]);
  });
});
