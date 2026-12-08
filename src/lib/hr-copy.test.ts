import { describe, expect, it } from "vitest";
import { hrBlock, sheetLink, sheetName, sheetNotes, sheetScores } from "./hr-copy";
import { scoreInterview } from "./scoring";
import { techIntern as t } from "./templates/tech-intern";

const FINAL12 = "5b2e60f6-4474-466a-9507-31c17fd82db0";
const ratings = { A1: 4, A2: 4, A3: 3, A4: 4, A5: 5, B1: 3, B2: 3, C1: 4, C2: 4, D1: 4 };
const score = scoreInterview(t, ratings);

describe("sheet copy", () => {
  it("scores come out in sheet row order, one per line", () => {
    expect(t.criteria.map((c) => c.id)).toEqual(["A1", "A2", "A3", "A4", "A5", "B1", "B2", "C1", "C2", "D1"]); // rows 13–22
    expect(sheetScores(t, ratings)).toBe("4\n4\n3\n4\n5\n3\n3\n4\n4\n4");
  });
  it("notes: one line per stage then overall, line breaks and tabs inside a note flattened", () => {
    const lines = sheetNotes(t, { [t.stages[0].id]: "built a\ntodo\tapp ", [t.stages[2].id]: "one hint" }, "solid\n\nbasics").split("\n");
    expect(lines).toHaveLength(t.stages.length + 1); // C47–C52
    expect(lines[0]).toBe("built a todo app");
    expect(lines[1]).toBe("");
    expect(lines[2]).toBe("one hint");
    expect(lines.at(-1)).toBe("solid basics");
  });
});

describe("HR block", () => {
  const h = { t, ratings, score, notes: "Clear about their project", roundId: FINAL12, number: 4, name: "Test Person",
    usn: "4XX00XX000", branch: "ISE", slot: "Wed 9 Dec, 9:45 AM", interviewer: "Deeksha" };
  it("has the total, the result, all 10 scores, the note and the sheet link", () => {
    expect(score.total).toBe(76);
    const { html, text } = hrBlock(h);
    expect(text).toContain("#4 Test Person (4XX00XX000, ISE · Wed 9 Dec, 9:45 AM · Interviewer: Deeksha)");
    expect(text).toContain("Total: 76 / 100 · Proceed to final round (Yes)");
    expect(text).toContain("4\t4\t3\t4\t5\t3\t3\t4\t4\t4");
    expect(text).toContain("Notes: Clear about their project");
    expect(html).toContain("<table");
    expect(html).toContain(">04 Test Person</a>");
  });
  it("escapes HTML in names and notes", () => {
    expect(hrBlock({ ...h, notes: "<b>x</b> & y" }).html).toContain("&lt;b&gt;x&lt;/b&gt; &amp; y");
  });
  it("no link for a round without a workbook, and no note line when there is no note", () => {
    const { text, html } = hrBlock({ ...h, roundId: "other", notes: "" });
    expect(text).not.toContain("Score sheet");
    expect(text).not.toContain("Notes:");
    expect(html).not.toContain("<a ");
  });
});

describe("sheet link", () => {
  it("opens the candidate's sheet in the round's workbook", () => {
    const l = sheetLink(FINAL12, 4, "Kartik M Patgar")!;
    expect(l).toContain("sourcedoc={9b402d5d-81f3-44a2-adbf-c83fe195afe7}");
    expect(decodeURIComponent(l)).toContain("activeCell='04 Kartik M Patgar'!A1");
    expect(sheetLink(FINAL12, null, "X")).toBeNull();
    expect(sheetName(12, "A very long candidate name indeed")).toHaveLength(31);
  });
});
