// What the interviewer copies after Finish: a short result block for the reply on HR's thread, and the scores and notes
// laid out to paste straight into the candidate's sheet in the OneDrive workbook (scores from F13, notes from C47).
import type { Template } from "./template";
import type { Ratings, Score } from "./scoring";

// The OneDrive workbook per round (file ids are not secrets). Rounds without one get no sheet link.
const WORKBOOKS: Record<string, string> = {
  "5b2e60f6-4474-466a-9507-31c17fd82db0": "9b402d5d-81f3-44a2-adbf-c83fe195afe7", // Final 12
  "f2815ab1-7f9c-4aa5-84ac-d5d059cf4273": "112e4a6b-b18b-4211-a19f-5f6c78a93134", // Test Round (TEST copy)
};

export const sheetName = (n: number, name: string) => `${String(n).padStart(2, "0")} ${name}`.slice(0, 31);

export function sheetLink(roundId: string, number: number | null, name: string): string | null {
  const id = WORKBOOKS[roundId];
  if (!id || !number) return null;
  const cell = encodeURIComponent(`'${sheetName(number, name)}'!A1`);
  return `https://advithpvtltd-my.sharepoint.com/personal/sathwik_l_advithitec_in/_layouts/15/Doc.aspx?sourcedoc={${id}}&action=view&activeCell=${cell}`;
}

// A note must stay in one cell: Excel splits pasted text into rows on line breaks and into columns on tabs.
const oneLine = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Scores in sheet order (the template's criteria order = rows 13–22), one per line, to paste at F13. */
export const sheetScores = (t: Template, ratings: Ratings) => t.criteria.map((c) => ratings[c.id] ?? "").join("\n");

/** Stage notes then overall notes, one per line, to paste at C47. */
export const sheetNotes = (t: Template, stageNotes: Record<string, string>, notes: string) =>
  [...t.stages.map((s) => oneLine(stageNotes[s.id])), oneLine(notes)].join("\n");

export type HrInput = {
  t: Template; ratings: Ratings; score: Score; notes: string; roundId: string; number: number | null; name: string;
  usn?: string; branch?: string; slot?: string; interviewer: string;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The result block for the HR thread, as HTML (Outlook keeps the table) and as plain text. */
export function hrBlock(h: HrInput): { html: string; text: string } {
  const who = `${h.number ? `#${h.number} ` : ""}${h.name}`;
  const meta = [[h.usn, h.branch].filter(Boolean).join(", "), h.slot, `Interviewer: ${h.interviewer}`].filter(Boolean).join(" · ");
  const result = `Total: ${h.score.total ?? "–"} / 100 · ${h.score.proceed ? "Proceed to final round" : "Not proceeding"}${h.score.label ? ` (${h.score.label})` : ""}`;
  const ids = h.t.criteria.map((c) => c.id), vals = ids.map((id) => String(h.ratings[id] ?? "–"));
  const note = oneLine(h.notes);
  const link = sheetLink(h.roundId, h.number, h.name);
  const td = "border:1px solid #999;padding:2px 8px;text-align:center";
  const html = [
    `<p><b>${esc(who)}</b>${meta ? ` (${esc(meta)})` : ""}<br><b>${esc(result)}</b></p>`,
    `<table style="border-collapse:collapse"><tr>${ids.map((i) => `<th style="${td}">${esc(i)}</th>`).join("")}</tr>`,
    `<tr>${vals.map((v) => `<td style="${td}">${esc(v)}</td>`).join("")}</tr></table>`,
    note ? `<p>Notes: ${esc(note)}</p>` : "",
    link ? `<p>Score sheet: <a href="${esc(link)}">${esc(sheetName(h.number!, h.name))}</a></p>` : "",
  ].join("");
  const text = [`${who}${meta ? ` (${meta})` : ""}`, result, "", ids.join("\t"), vals.join("\t"), "",
    note ? `Notes: ${note}` : null, link ? `Score sheet: ${link}` : null].filter((l) => l !== null).join("\n").trim();
  return { html, text };
}
