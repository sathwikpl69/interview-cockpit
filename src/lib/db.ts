"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { CandidateFields } from "./candidate";
import type { Ratings } from "./scoring";
import { templateSchema, type Template } from "./template";
import { techIntern } from "./templates/tech-intern";
export { inviteLink, invitedEmail, linkToken } from "./invite-email";

// All data access goes through here. Row level security in supabase/schema.sql decides who may read/write.
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://missing-supabase-url",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing-key",
);

// Same JSON whatever the key order (the database reorders object keys).
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

// What decides a score: skills, weights, which stage scores what, and the pass rule.
const scoringKey = (t: Template) => canon({ criteria: t.criteria, passRule: t.passRule, stages: t.stages.map((s) => [s.id, s.criteria]) });

export type TemplateRow = { id: string; name: string; content: Template; source: "builtin" | "manual" | "ai"; checked: boolean; updated_at: string };
export type RoundRow = { id: string; name: string; template_id: string | null; template_snapshot: Template; created_at: string };
export type CandidateRow = { id: string; round_id: string; number: number | null; name: string; fields: CandidateFields; assigned_to: string | null };
export type InterviewRow = {
  id: string; candidate_id: string; interviewer_email: string; interviewer_name: string;
  status: "not_started" | "in_progress" | "done"; ratings: Ratings; stage_notes: Record<string, string>; notes: string;
  task_ids: string[]; current_stage: number; total: number | null; proceed: boolean | null; started_at: string | null; finished_at: string | null;
  updated_at: string;
};
export type TeamMember = { email: string; display_name: string; is_admin: boolean; is_interviewer: boolean };
export type AuditRow = { id: number; at: string; actor: string; action: "insert" | "update" | "delete"; table_name: string; row_id: string | null; round_id: string | null; details: Record<string, unknown> };

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export const db = {
  /**
   * The team row for the signed-in email (taken from the browser's session, so no extra trip to the auth server;
   * the query itself still runs with the session token and row level security). null = really not on the team.
   * A failed lookup throws – never null – and is tried twice, because the first connection here sometimes hangs.
   */
  async me(email: string): Promise<TeamMember | null> {
    const find = () => supabase.from("allowed_users").select("*").eq("email", email.toLowerCase()).maybeSingle();
    let r = await find();
    if (r.error) r = await find();
    return must(r) as TeamMember | null;
  },
  team: async () => must(await supabase.from("allowed_users").select("*").order("display_name")) as TeamMember[],
  addMember: async (m: TeamMember) => must(await supabase.from("allowed_users").insert({ ...m, email: m.email.toLowerCase().trim() })),
  /**
   * Has Supabase email a team member their invitation: one click on its button signs them in, then they set a
   * password for later sign-ins. Requested by the server (/api/invite), which checks the caller is an admin.
   */
  invite: async (email: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch("/api/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ email: email.toLowerCase().trim() }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Invite failed (${res.status}).`);
  },
  // The database refuses changes to your own row (so the team always keeps an admin); "0 rows" means refused.
  updateMember: async (email: string, patch: Partial<Pick<TeamMember, "is_admin" | "is_interviewer" | "display_name">>) => {
    const rows = must(await supabase.from("allowed_users").update(patch).eq("email", email).select()) as TeamMember[];
    if (!rows.length) throw new Error("Not allowed. You cannot change your own roles.");
  },
  removeMember: async (email: string) => {
    const rows = must(await supabase.from("allowed_users").delete().eq("email", email).select()) as TeamMember[];
    if (!rows.length) throw new Error("Not allowed. You cannot remove yourself.");
  },

  /** Lists templates; an admin's first visit adds the built-in Tech Intern template. */
  async templates(isAdmin = false): Promise<TemplateRow[]> {
    const list = async () => must(await supabase.from("templates").select("*").order("updated_at", { ascending: false })) as TemplateRow[];
    const rows = await list();
    const builtin = rows.find((r) => r.source === "builtin");
    if (!isAdmin) return rows;
    if (builtin) {
      // The ready-made template cannot be edited in the app, so it always follows the code (new questions, fixes).
      // Rounds keep their own frozen copy, so this never changes a running round.
      // Only a row with the same name is this template: a database holding a different ready-made one (e.g. your real
      // questions, while the public code carries only the sample) is never overwritten by it.
      if (builtin.name !== techIntern.name || canon(builtin.content) === canon(techIntern)) return rows;
      must(await supabase.from("templates").update({ content: techIntern, name: techIntern.name }).eq("id", builtin.id).select());
      return list();
    }
    const ins = await supabase.from("templates").insert({ name: techIntern.name, content: techIntern, source: "builtin", checked: true });
    // 23505 = another page added it at the same moment; a unique index allows only one.
    if (ins.error && ins.error.code !== "23505") throw new Error(ins.error.message);
    return list();
  },
  template: async (id: string) => must(await supabase.from("templates").select("*").eq("id", id).single()) as TemplateRow,
  async saveTemplate(t: { id?: string; content: Template; source?: TemplateRow["source"]; checked: boolean }): Promise<TemplateRow> {
    const content = templateSchema.parse(t.content); // never store an invalid template
    const row = { name: content.name, content, checked: t.checked, updated_at: new Date().toISOString(), ...(t.source ? { source: t.source } : {}) };
    const q = t.id ? supabase.from("templates").update(row).eq("id", t.id) : supabase.from("templates").insert(row);
    return must(await q.select().single()) as TemplateRow;
  },
  deleteTemplate: async (id: string) => {
    const rows = must(await supabase.from("templates").delete().eq("id", id).select()) as TemplateRow[];
    if (!rows.length) throw new Error("Not deleted. Only admins can delete templates, and the ready-made one stays.");
  },

  rounds: async () => (must(await supabase.from("rounds").select("*").order("created_at", { ascending: false })) as RoundRow[]).map(withDefaults),
  round: async (id: string) => withDefaults(must(await supabase.from("rounds").select("*").eq("id", id).single()) as RoundRow),
  async createRound(name: string, tpl: TemplateRow): Promise<RoundRow> {
    if (!tpl.checked) throw new Error("Review and mark this template as checked before using it.");
    return must(await supabase.from("rounds").insert({ name, template_id: tpl.id, template_snapshot: tpl.content }).select().single()) as RoundRow;
  },
  /** hasFinished: some interviews are done. Then only questions, tasks and guides may change, never what decides a score. */
  async refreshRoundTemplate(r: RoundRow, hasFinished: boolean) {
    if (!r.template_id) throw new Error("The template this round was made from has been deleted.");
    const tpl = (await this.templates(true)).find((x) => x.id === r.template_id); // also brings the ready-made one up to date
    if (!tpl) throw new Error("The template this round was made from has been deleted.");
    if (hasFinished && scoringKey(tpl.content) !== scoringKey(r.template_snapshot))
      throw new Error("The skills, weights or pass rule have changed since this round started, and some interviews are finished. Create a new round for the latest version.");
    const rows = must(await supabase.from("rounds").update({ template_snapshot: tpl.content }).eq("id", r.id).select()) as RoundRow[];
    if (!rows.length) throw new Error("Not changed. Only admins can update a round.");
  },
  deleteRound: async (id: string) => {
    const rows = must(await supabase.from("rounds").delete().eq("id", id).select()) as RoundRow[];
    if (!rows.length) throw new Error("Not deleted. Only admins can delete rounds.");
  },

  candidates: async (roundId: string) =>
    must(await supabase.from("candidates").select("*").eq("round_id", roundId).order("number", { ascending: true, nullsFirst: false })) as CandidateRow[],
  candidate: async (id: string) => must(await supabase.from("candidates").select("*").eq("id", id).single()) as CandidateRow,
  async addCandidates(roundId: string, list: CandidateFields[], startNumber: number) {
    const rows = list.map((f, i) => ({ round_id: roundId, number: startNumber + i, name: f.name.trim(), fields: f }));
    return must(await supabase.from("candidates").insert(rows).select()) as CandidateRow[];
  },
  updateCandidate: async (id: string, patch: Partial<Pick<CandidateRow, "name" | "fields" | "number" | "assigned_to">>) =>
    must(await supabase.from("candidates").update(patch).eq("id", id)),
  deleteCandidate: async (id: string) => {
    const rows = must(await supabase.from("candidates").delete().eq("id", id).select()) as CandidateRow[];
    if (!rows.length) throw new Error("Not deleted. Only admins can delete candidates.");
  },
  /** Candidates assigned to me, plus any I have an interview with, across all rounds. */
  async myCandidates(email: string): Promise<CandidateRow[]> {
    const mine = must(await supabase.from("interviews").select("candidate_id").eq("interviewer_email", email)) as { candidate_id: string }[];
    const ids = mine.map((m) => m.candidate_id);
    const q = supabase.from("candidates").select("*");
    return must(await (ids.length ? q.or(`assigned_to.eq."${email}",id.in.(${ids.join(",")})`) : q.eq("assigned_to", email))) as CandidateRow[];
  },
  allCandidates: async () => must(await supabase.from("candidates").select("*")) as CandidateRow[],
  allInterviews: async () => must(await supabase.from("interviews").select("*")) as InterviewRow[],
  audit: async (limit = 300) => must(await supabase.from("audit_log").select("*").order("at", { ascending: false }).limit(limit)) as AuditRow[],

  interviewsForRound: async (candidateIds: string[]) =>
    candidateIds.length ? (must(await supabase.from("interviews").select("*").in("candidate_id", candidateIds)) as InterviewRow[]) : [],
  interview: async (id: string) => must(await supabase.from("interviews").select("*").eq("id", id).single()) as InterviewRow,
  /** Gets this interviewer's interview for a candidate, creating it if needed. */
  async openInterview(candidateId: string, me: TeamMember): Promise<InterviewRow> {
    // ignoreDuplicates: a double click creates one row, not an error.
    must(await supabase.from("interviews").upsert({ candidate_id: candidateId, interviewer_email: me.email, interviewer_name: me.display_name },
      { onConflict: "candidate_id,interviewer_email", ignoreDuplicates: true }));
    return must(await supabase.from("interviews").select("*").eq("candidate_id", candidateId).eq("interviewer_email", me.email).single()) as InterviewRow;
  },
  async saveInterview(id: string, patch: Partial<InterviewRow>) {
    const rows = must(await supabase.from("interviews").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("id")) as { id: string }[];
    if (!rows.length) throw new Error("Not saved. Only the interviewer who ran this interview can change it.");
  },
};

// A round keeps the template as it was when the round was made; fields added to the template later
// (topics, constraints, run output…) get their defaults here so older rounds still open.
function withDefaults(r: RoundRow): RoundRow {
  const p = templateSchema.safeParse(r.template_snapshot);
  return p.success ? { ...r, template_snapshot: p.data } : r;
}
