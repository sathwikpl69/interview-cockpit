import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildCandidates, exportMarkSheet, guessHeaderRow, guessMapping, importCandidates, isBlocked, parseCsv, readSheets } from "./excel";
import { techIntern } from "./templates/tech-intern";

// Synthetic data only.
async function hrSheet() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Top 30");
  ws.addRow(["Shortlist from HR"]);
  ws.addRow(["Sl No", "Student Name", "USN", "Branch", "Email", "Phone", "GitHub Link", "CGPA"]);
  ws.addRow([1, "Test Student One", "4XX23CS001", "CSE", "one@example.com", "9000000001", "https://github.com/test-one", 8.1]);
  ws.addRow([2, "Test Student Two", "4XX23IS002", "ISE", "two@example.com", "9000000002", "https://github.com/test-two", 7.9]);
  ws.addRow([3, "Hidden Student", "4XX23EC003", "ECE", "", "", "", 7]).hidden = true;
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

describe("importCandidates", () => {
  it("finds the header row, maps fields, skips hidden rows and never imports phone or email", async () => {
    const r = await importCandidates(await hrSheet(), "student");
    expect(r.rows.map((x) => x.name)).toEqual(["Test Student One", "Test Student Two"]);
    expect(r.rows[0]).toMatchObject({ usn: "4XX23CS001", branch: "CSE", github: "https://github.com/test-one", cgpa: "8.1", kind: "student" });
    expect(JSON.stringify(r.rows)).not.toMatch(/example\.com|9000000001/);
    expect(r.ignored).toEqual(expect.arrayContaining(["Email", "Phone"]));
  });

  it("explains when there is no name column", async () => {
    const wb = new ExcelJS.Workbook(); wb.addWorksheet("x").addRow(["USN", "Branch"]);
    await expect(importCandidates((await wb.xlsx.writeBuffer()) as ArrayBuffer, "student")).rejects.toThrow(/Name/);
  });
});

describe("flexible import", () => {
  it("never maps a contact column, even when its name contains a field word", () => {
    // "College Email ID" contains "college" but is an email column; it must not land in College.
    const m = guessMapping(["Name", "College Email ID", "College", "Parent Phone", "Residential Address", "DOB"]);
    expect(m).toEqual(["name", "", "college", "", "", ""]);
    expect(["College Email ID", "Parent Phone", "Residential Address", "DOB", "Mobile No", "WhatsApp", "Aadhaar"].every(isBlocked)).toBe(true);
    expect(isBlocked("College")).toBe(false);
  });

  it("ignores a contact column even if someone maps it by hand", () => {
    const rows = [["Name", "Personal Email"], ["Test One", "one@example.com"]];
    const out = buildCandidates(rows, 0, ["name", "usn"], "student");
    expect(out).toEqual([{ name: "Test One", kind: "student" }]);
  });

  it("uses the mapping you choose for unusual headers", () => {
    const rows = [["Candidate", "Univ Seat No", "Dept"], ["Test One", "4XX23CS001", "CSE"], ["", "", ""], ["Test Two", "4XX23IS002", "ISE"]];
    expect(guessMapping(rows[0])).toEqual(["", "", "branch"]); // "Candidate" alone and "Univ Seat No" are not recognised
    const out = buildCandidates(rows, 0, ["name", "usn", "branch"], "student");
    expect(out.map((c) => [c.name, c.usn, c.branch])).toEqual([["Test One", "4XX23CS001", "CSE"], ["Test Two", "4XX23IS002", "ISE"]]);
  });

  it("finds the header row below a title, and falls back to the first row", () => {
    expect(guessHeaderRow([["Shortlist"], [], ["Sl", "Student Name"], ["1", "A"]])).toBe(2);
    expect(guessHeaderRow([["Candidate", "Seat"], ["A", "1"]])).toBe(0);
  });

  it("reads CSV with quotes, commas inside quotes and Windows line endings", async () => {
    expect(parseCsv('Name,Branch\r\n"Rao, Test",CSE\r\n"He said ""hi""",ISE\n')).toEqual([["Name", "Branch"], ["Rao, Test", "CSE"], ['He said "hi"', "ISE"]]);
    const sheets = await readSheets(new TextEncoder().encode("Name,USN\nTest One,4XX23CS001\n").buffer as ArrayBuffer, "list.csv");
    expect(sheets).toEqual([{ name: "list.csv", rows: [["Name", "USN"], ["Test One", "4XX23CS001"]] }]);
  });

  it("reads every sheet of a workbook and leaves out hidden rows", async () => {
    const sheets = await readSheets(await hrSheet(), "hr.xlsx");
    expect(sheets[0].name).toBe("Top 30");
    expect(sheets[0].rows.map((r) => r[1])).toEqual(["", "Student Name", "Test Student One", "Test Student Two"]);
  });

  it("refuses old .xls files with a clear message", async () => {
    await expect(readSheets(new ArrayBuffer(8), "old.xls")).rejects.toThrow(/xlsx/);
  });
});

describe("exportMarkSheet", () => {
  it("writes panel scores and a ranked panel summary", async () => {
    const c = { name: "Test Student One", usn: "4XX23CS001", kind: "student" as const };
    const buf = await exportMarkSheet(techIntern, [
      { candidate: c, interviewer: "Interviewer A", ratings: { A1: 4, A2: 4, A3: 3, A4: 4, A5: 5, B1: 3, B2: 3, C1: 4, C2: 4, D1: 4 }, notes: "ok" },
      { candidate: c, interviewer: "Interviewer B", ratings: { A1: 4, A2: 3, A3: 3, A4: 4, A5: 4, B1: 3, B2: 4, C1: 4, C2: 3, D1: 4 }, notes: "" },
    ]);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    const scores = wb.getWorksheet("Panel scores")!, sum = wb.getWorksheet("Panel summary")!;
    expect(scores.rowCount).toBe(3);
    expect(scores.getRow(2).getCell(15).value).toBe(76); // 4 info cols + 10 criteria, then total
    expect(sum.getRow(2).values).toEqual(expect.arrayContaining(["Test Student One", 74, "Yes", 1]));
  });
});
