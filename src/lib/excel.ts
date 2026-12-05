import ExcelJS from "exceljs";
import type { CandidateFields } from "./candidate";
import type { Template } from "./template";
import { panelSummary, scoreInterview, type Ratings } from "./scoring";

// ---------- import (HR's candidate list) ----------

// Header text -> field (first guess; the import preview lets you change every column).
const HEADER_MATCH: [RegExp, keyof CandidateFields][] = [
  [/^(student\s*|candidate\s*|full\s*)?name$/i, "name"],
  [/\busn\b|roll\s*no|register(ation)?\s*(no|number)/i, "usn"],
  [/college|institut/i, "college"],
  [/branch|department|\bdept\b|stream|discipline/i, "branch"],
  [/\bsem(ester)?\b/i, "semester"],
  [/cgpa|sgpa|gpa/i, "cgpa"],
  [/github|project\s*link|portfolio/i, "github"],
  [/linkedin/i, "linkedin"],
  [/resume|\bcv\b/i, "resumeUrl"],
  [/company|employer|organi[sz]ation/i, "company"],
  [/designation|current\s*role|job\s*title/i, "currentRole"],
  [/experience|\byoe\b/i, "yearsExperience"],
  [/notice/i, "noticePeriod"],
];

// Personal contact data is never imported, whatever the column is mapped to. Checked before any field match,
// so "College Email ID" counts as an email column, not a college column.
const BLOCKED = /e-?mail|phone|mobile|contact|whats\s*app|address|birth|\bdob\b|aadha+r|\bpan\b|parent|father|mother|guardian/i;
export const isBlocked = (header: string) => BLOCKED.test(header);

export type Mapping = (keyof CandidateFields | "")[];
export type SheetData = { name: string; rows: string[][] };

const cellText = (v: ExcelJS.CellValue): string => {
  if (v == null) return "";
  if (typeof v === "object") {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if ("text" in v && v.text != null) return String(typeof v.text === "object" ? (v.text as { richText: { text: string }[] }).richText.map((r) => r.text).join("") : v.text).trim();
    if ("hyperlink" in v) return String(v.hyperlink).trim();
    if ("result" in v) return v.result == null ? "" : String(v.result).trim();
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("error" in v) return "";
  }
  return String(v).trim();
};

/** Minimal RFC 4180 CSV reader: quotes, "" escapes, commas and line breaks inside quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

/** Reads every sheet (or the CSV) into plain text rows. Hidden rows (HR's filter) are left out. */
export async function readSheets(data: ArrayBuffer, fileName: string): Promise<SheetData[]> {
  const ext = fileName.toLowerCase().split(".").pop();
  if (ext === "csv") return [{ name: fileName, rows: parseCsv(new TextDecoder().decode(data)) }];
  if (ext !== "xlsx") throw new Error("Use an .xlsx or .csv file. For an old .xls file, open it in Excel and save it as .xlsx.");
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(data); } catch { throw new Error("This file could not be read. If it is password-protected, ask HR for an unlocked copy."); }
  return wb.worksheets.map((ws) => {
    const rows: string[][] = [];
    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      if (row.hidden) continue;
      const cells: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) cells.push(cellText(row.getCell(c).value));
      rows.push(cells);
    }
    return { name: ws.name, rows };
  }).filter((s) => s.rows.some((r) => r.some(Boolean)));
}

/** First guess for each column; blocked (contact) columns are always "". */
export function guessMapping(headers: string[]): Mapping {
  const used = new Set<string>();
  return headers.map((h) => {
    if (!h || isBlocked(h)) return "";
    const hit = HEADER_MATCH.find(([re, f]) => re.test(h) && !used.has(f));
    if (!hit) return "";
    used.add(hit[1]);
    return hit[1];
  });
}

/** The header is the first of the top 10 rows with a recognised name column; otherwise the first non-empty row. */
export function guessHeaderRow(rows: string[][]): number {
  for (let i = 0; i < Math.min(10, rows.length); i++) if (guessMapping(rows[i]).includes("name")) return i;
  return Math.max(0, rows.findIndex((r) => r.some(Boolean)));
}

/** Turns the rows below the header into candidates using the chosen mapping. Rows without a name are skipped. */
export function buildCandidates(rows: string[][], headerRow: number, mapping: Mapping, kind: CandidateFields["kind"]): CandidateFields[] {
  const headers = rows[headerRow] ?? [];
  const out: CandidateFields[] = [];
  for (const row of rows.slice(headerRow + 1)) {
    const c: CandidateFields = { name: "", kind };
    mapping.forEach((f, col) => { if (f && !isBlocked(headers[col] ?? "") && row[col]) (c as Record<string, string>)[f] = row[col]; });
    if (c.name) out.push(c);
  }
  return out;
}

export type ImportResult = { rows: CandidateFields[]; mapped: Record<string, string>; ignored: string[] };

/** One-step import with the automatic guesses (the first sheet that has a name column). */
export async function importCandidates(data: ArrayBuffer, kind: CandidateFields["kind"], fileName = "list.xlsx"): Promise<ImportResult> {
  for (const sheet of await readSheets(data, fileName)) {
    const h = guessHeaderRow(sheet.rows), headers = sheet.rows[h] ?? [], mapping = guessMapping(headers);
    if (!mapping.includes("name")) continue;
    const mapped: Record<string, string> = {}, ignored: string[] = [];
    headers.forEach((head, i) => { if (!head) return; if (mapping[i]) mapped[head] = mapping[i]; else ignored.push(head); });
    return { rows: buildCandidates(sheet.rows, h, mapping, kind), mapped, ignored };
  }
  throw new Error("No sheet with a name column was found. Make sure one column header says “Name”.");
}

// ---------- export (mark sheet for HR / CTO) ----------

export type MarkRow = { candidate: CandidateFields; interviewer: string; ratings: Ratings; notes: string; date?: string };

/** Same layout as the grading sheet: "Panel scores" (one row per interviewer) + "Panel summary". */
export async function exportMarkSheet(t: Template, rows: MarkRow[]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const head = (ws: ExcelJS.Worksheet) => { ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; };

  const ps = wb.addWorksheet("Panel scores");
  ps.addRow(["Candidate", "USN / Company", "Interviewer", "Date", ...t.criteria.map((c) => `${c.id} ${c.name} (1-5)`), "Total (/100)", "Label", "Proceed", "Notes"]);
  for (const r of rows) {
    const s = scoreInterview(t, r.ratings);
    ps.addRow([r.candidate.name, r.candidate.usn || r.candidate.company || "", r.interviewer, r.date ?? "",
      ...t.criteria.map((c) => r.ratings[c.id] ?? ""), s.total ?? "", s.label ?? "", s.complete ? (s.proceed ? "Yes" : "No") : "", r.notes]);
  }
  head(ps);

  const sum = wb.addWorksheet("Panel summary");
  sum.addRow(["Candidate", "USN / Company", "Interviewers", "Average total", "Label", "Proceed", "Discuss (gap ≥ 2)", "Why not", "Rank"]);
  const byCandidate = new Map<string, MarkRow[]>();
  for (const r of rows) { const k = r.candidate.name + "|" + (r.candidate.usn ?? r.candidate.company ?? ""); byCandidate.set(k, [...(byCandidate.get(k) ?? []), r]); }
  const summaries = [...byCandidate.values()].map((rs) => ({ c: rs[0].candidate, p: panelSummary(t, rs.map((x) => x.ratings)), who: rs.map((x) => x.interviewer).join(", ") }));
  summaries.sort((a, b) => (b.p.total ?? -1) - (a.p.total ?? -1));
  summaries.forEach((s, i) => sum.addRow([s.c.name, s.c.usn || s.c.company || "", s.who, s.p.total ?? "", s.p.label ?? "",
    s.p.complete ? (s.p.proceed ? "Yes" : "No") : "", s.p.discuss.join(", "), s.p.proceed ? "" : s.p.reasons.join("; "), s.p.total == null ? "" : i + 1]));
  head(sum);

  for (const ws of [ps, sum]) ws.columns.forEach((col) => { col.width = 16; });
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
