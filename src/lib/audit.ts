import type { AuditRow } from "./db";

export type AuditNames = { candidateOfInterview: Map<string, string>; candidate: Map<string, string>; round: Map<string, string> };

type Change = { from: unknown; to: unknown };
const isChange = (v: unknown): v is Change => !!v && typeof v === "object" && "from" in v && "to" in v;
const show = (v: unknown) => (v === null || v === undefined || v === "" ? "–" : typeof v === "boolean" ? (v ? "yes" : "no") : typeof v === "object" ? JSON.stringify(v) : String(v));
const LABEL: Record<string, string> = { is_admin: "admin", is_interviewer: "interviewer", assigned_to: "interviewer", display_name: "name", checked: "checked", number: "interview #" };

/** One readable line for an audit entry. */
export function describeAudit(a: AuditRow, n: AuditNames): string {
  const d = a.details as Record<string, unknown>;
  const name = String(d.name ?? "");
  switch (a.table_name) {
    case "interviews": {
      const who = n.candidateOfInterview.get(a.row_id ?? "") ?? "a candidate";
      if (a.action === "insert") return `Opened an interview with ${who}`;
      if (a.action === "delete") return `Deleted an interview with ${who}`;
      const st = isChange(d.status) ? d.status : null;
      const total = isChange(d.total) ? ` – total ${show(d.total.to)}` : "";
      if (st?.to === "done") return `Finished the interview with ${who}${total}`;
      if (st?.from === "done") return `Reopened the finished interview with ${who} to edit scores`;
      if (st?.to === "in_progress") return `Started the interview with ${who}`;
      const parts: string[] = [];
      if (isChange(d.ratings)) {
        const from = (d.ratings.from ?? {}) as Record<string, unknown>, to = (d.ratings.to ?? {}) as Record<string, unknown>;
        for (const k of [...new Set([...Object.keys(from), ...Object.keys(to)])].sort())
          if (from[k] !== to[k]) parts.push(`${k} ${show(from[k])} → ${show(to[k])}`);
      }
      if (isChange(d.notes) || isChange(d.stage_notes)) parts.push("notes edited");
      return `Changed scores for ${who}: ${parts.join(", ") || "details"}${total}`;
    }
    case "candidates": {
      const who = name || n.candidate.get(a.row_id ?? "") || "a candidate";
      if (a.action !== "update") return `${a.action === "insert" ? "Added" : "Deleted"} candidate ${who}`;
      return `Changed candidate ${who}: ${changes(d)}`;
    }
    case "rounds":
      return a.action === "update" ? `Changed round ${n.round.get(a.row_id ?? "") ?? ""}: ${changes(d)}` : `${a.action === "insert" ? "Created" : "Deleted"} round ${name}`;
    case "templates":
      return a.action === "update" ? `Edited template${isChange(d.name) ? ` ${show(d.name.to)}` : ""}: ${changes(d)}` : `${a.action === "insert" ? "Created" : "Deleted"} template ${name}`;
    case "allowed_users":
      return a.action === "insert" ? `Added ${a.row_id} to the team` : a.action === "delete" ? `Removed ${a.row_id} from the team` : `Changed ${a.row_id}: ${changes(d)}`;
    default:
      return `${a.action} ${a.table_name}`;
  }
}

function changes(d: Record<string, unknown>) {
  return Object.entries(d).filter(([, v]) => isChange(v))
    .map(([k, v]) => (k === "content" ? "template text" : k === "fields" ? "details" : `${LABEL[k] ?? k} ${show((v as Change).from)} → ${show((v as Change).to)}`))
    .join(", ") || (d.content ? "template text" : "details");
}
