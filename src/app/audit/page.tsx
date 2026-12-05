"use client";
import { useMemo, useState } from "react";
import { db } from "@/lib/db";
import { describeAudit } from "@/lib/audit";
import { useLoad } from "@/hooks/use-load";
import { useMe } from "@/components/auth-gate";
import { ErrorNote, NativeSelect, PageHeader, LoadState } from "@/components/bits";

const TYPES: Record<string, string> = { interviews: "Scores", candidates: "Candidates", rounds: "Rounds", templates: "Templates", allowed_users: "Team" };

/** Every change, newest first. Written by the database; nobody can edit or delete it. Admins only. */
export default function AuditPage() {
  const me = useMe();
  const data = useLoad(async () => {
    if (!me.is_admin) return null;
    const [rows, rounds, cands, ivs] = await Promise.all([db.audit(500), db.rounds(), db.allCandidates(), db.allInterviews()]);
    const candName = new Map(cands.map((c) => [c.id, c.name]));
    // Deleted rows are gone from their tables, but their names are still in the log itself.
    for (const r of rows) if (r.table_name === "candidates" && r.row_id && typeof r.details.name === "string") candName.set(r.row_id, candName.get(r.row_id) ?? r.details.name);
    return {
      rows, rounds,
      names: { candidateOfInterview: new Map(ivs.map((i) => [i.id, candName.get(i.candidate_id) ?? "a candidate"])), candidate: candName, round: new Map(rounds.map((r) => [r.id, r.name])) },
    };
  }, [me.is_admin]);
  const [who, setWho] = useState(""), [type, setType] = useState(""), [round, setRound] = useState("");

  const rows = useMemo(() => (data.data?.rows ?? []).filter((r) => (!who || r.actor === who) && (!type || r.table_name === type) && (!round || r.round_id === round)), [data.data, who, type, round]);
  if (!me.is_admin) return <ErrorNote error="Only admins can see the audit log." />;
  if (!data.data) return <LoadState error={data.error} label="Loading the audit log…" />;
  const people = [...new Set(data.data.rows.map((r) => r.actor))].sort();

  return (
    <div>
      <PageHeader title="Audit log" sub="Every change: who, when and what (old → new). Recorded by the database; nobody can edit or delete it. Latest 500 shown." />
      <div className="mb-4 grid max-w-3xl grid-cols-3 gap-3">
        <NativeSelect aria-label="Filter by person" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{people.map((p) => <option key={p} value={p}>{p}</option>)}</NativeSelect>
        <NativeSelect aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect>
        <NativeSelect aria-label="Filter by round" value={round} onChange={(e) => setRound(e.target.value)}><option value="">All rounds</option>{data.data.rounds.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</NativeSelect>
      </div>
      {rows.length === 0 ? <p className="rounded-lg border border-dashed bg-card px-4 py-8 text-center text-muted-foreground">No changes match.</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr><th className="px-3 py-2 font-medium">When</th><th className="px-3 py-2 font-medium">Who</th><th className="px-3 py-2 font-medium">Type</th><th className="px-3 py-2 font-medium">What changed</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="border-b align-top last:border-0">
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted-foreground">{new Date(r.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                <td className="px-3 py-2">{r.actor}</td>
                <td className="px-3 py-2">{TYPES[r.table_name] ?? r.table_name}</td>
                <td className="px-3 py-2">{describeAudit(r, data.data!.names)}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
