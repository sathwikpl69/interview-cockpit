"use client";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { db, type CandidateRow, type InterviewRow } from "@/lib/db";
import { exportMarkSheet } from "@/lib/excel";
import { scoreInterview, type Score } from "@/lib/scoring";
import { useLoad } from "@/hooks/use-load";
import { useLive } from "@/hooks/use-live";
import { useMe, useMode } from "@/components/auth-gate";
import { Button } from "@/components/ui/button";
import { PageHeader, download, LoadState } from "@/components/bits";
import { BackButton } from "@/components/person";
import { cn } from "@/lib/utils";

// The round's score sheet, one row per candidate, updating live as each interviewer scores (same columns as the
// grading sheet's "Panel scores"). Admins see everyone; an interviewer sees only their own interviews.
export default function ScoreSheetPage() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const { mode } = useMode();
  const admin = me.is_admin && mode === "admin";
  const round = useLoad(() => db.round(id), [id]);
  const data = useLoad(async () => {
    const cands = await db.candidates(id);
    return { cands, interviews: await db.interviewsForRound(cands.map((c) => c.id)) };
  }, [id]);
  useLive(data.reload, ["candidates", "interviews"]);
  const t = round.data?.template_snapshot;

  type Row = { c: CandidateRow; iv: InterviewRow | null; s: Score | null };
  const rows = useMemo((): Row[] => {
    if (!t || !data.data) return [];
    const list = data.data.interviews.filter((i) => admin || i.interviewer_email === me.email);
    return [...data.data.cands]
      .sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9))
      .flatMap((c): Row[] => {
        const ivs = list.filter((i) => i.candidate_id === c.id);
        if (!ivs.length) return admin ? [{ c, iv: null, s: null }] : [];
        return ivs.map((iv) => ({ c, iv, s: scoreInterview(t, iv.ratings ?? {}) }));
      });
  }, [t, data.data, admin, me.email]);

  if (!round.data || !t) return <LoadState error={round.error} label="Loading the score sheet…" />;
  const done = rows.filter((r) => r.iv?.status === "done").length;

  async function exportSheet() {
    try {
      const buf = await exportMarkSheet(t!, rows.filter((r) => r.iv?.status === "done").map((r) => ({
        candidate: r.c.fields, interviewer: r.iv!.interviewer_name, ratings: r.iv!.ratings, notes: r.iv!.notes,
        date: r.iv!.finished_at ? new Date(r.iv!.finished_at).toLocaleDateString("en-IN") : "",
      })));
      download(`${round.data!.name} – score sheet.xlsx`, buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-4">
      <BackButton fallback={`/rounds/${id}`} />
      <PageHeader title={`Score sheet – ${round.data.name}`} sub={`Updates live as interviews are scored · ${done} of ${rows.length} finished. Scores in progress show in grey.`}>
        <Button onClick={exportSheet} disabled={!done}>Download Excel (finished interviews)</Button>
      </PageHeader>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2">#</th><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">Interviewer</th>
              {t.criteria.map((c) => <th key={c.id} className="px-2 py-2 text-center" title={`${c.name} · weight ${c.weight}`}>{c.id}</th>)}
              <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2">Result</th><th className="min-w-64 px-3 py-2">Overall notes</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ c, iv, s }) => {
              const final = iv?.status === "done";
              return (
                <tr key={iv?.id ?? c.id} className={cn(!final && "text-muted-foreground")}>
                  <td className="px-3 py-2 tabular-nums">{c.number ?? ""}</td>
                  <td className="whitespace-nowrap px-3 py-2"><span className="font-medium text-foreground">{c.name}</span><span className="block text-xs">{c.fields.usn ?? c.fields.company ?? ""}</span></td>
                  <td className="whitespace-nowrap px-3 py-2">{iv?.interviewer_name ?? "–"}</td>
                  {t.criteria.map((k) => <td key={k.id} className={cn("px-2 py-2 text-center tabular-nums", iv?.ratings?.[k.id] === 1 && "font-semibold text-over")}>{iv?.ratings?.[k.id] ?? ""}</td>)}
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{s?.total ?? ""}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {!iv ? "Not interviewed" : !final ? "In progress" : s?.proceed ? <span className="font-medium text-pass">Proceed · {s.label}</span> : `Not proceeding · ${s?.label ?? ""}`}
                  </td>
                  <td className="px-3 py-2 text-xs">{iv?.notes ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
