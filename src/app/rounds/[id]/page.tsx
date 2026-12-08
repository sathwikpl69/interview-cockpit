"use client";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { db, type CandidateRow, type InterviewRow } from "@/lib/db";
import { EXPERIENCED_FIELDS, STUDENT_FIELDS, type CandidateFields } from "@/lib/candidate";
import { exportMarkSheet, readSheets, type SheetData } from "@/lib/excel";
import { panelSummary } from "@/lib/scoring";
import { useLoad } from "@/hooks/use-load";
import { useLive } from "@/hooks/use-live";
import { useMe, useMode } from "@/components/auth-gate";
import { ImportDialog } from "@/components/import-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorNote, NativeSelect, PageHeader, download, LoadState } from "@/components/bits";
import { BackButton, Person } from "@/components/person";

export default function RoundPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const { mode } = useMode();
  const admin = me.is_admin && mode === "admin";
  const round = useLoad(() => db.round(id), [id]);
  const team = useLoad(() => db.team());
  const data = useLoad(async () => {
    const cands = await db.candidates(id);
    return { cands, interviews: await db.interviewsForRound(cands.map((c) => c.id)) };
  }, [id]);
  useLive(data.reload, ["candidates", "interviews"]);
  const [importing, setImporting] = useState<{ sheets: SheetData[]; fileName: string } | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CandidateRow | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = round.data?.template_snapshot;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data.data?.cands ?? [])
      .filter((c) => !q || [c.name, c.fields.usn, c.fields.branch, c.fields.company].some((v) => v?.toLowerCase().includes(q)))
      .map((c) => {
        const all = (data.data?.interviews ?? []).filter((i) => i.candidate_id === c.id);
        const myDone = all.some((i) => i.interviewer_email === me.email && i.status === "done");
        // Interviewer view: other interviewers' scores stay hidden until your own interview is finished, so nobody is swayed.
        const ivs = admin || myDone ? all : all.filter((i) => i.interviewer_email === me.email);
        return { c, ivs, mine: ivs.find((i) => i.interviewer_email === me.email), panel: t ? panelSummary(t, ivs.filter((i) => i.status === "done").map((i) => i.ratings)) : null };
      });
  }, [data.data, query, me.email, t, admin]);

  const nextNumber = () => Math.max(0, ...(data.data?.cands ?? []).map((c) => c.number ?? 0)) + 1;

  async function onFile(file: File) {
    try {
      const sheets = await readSheets(await file.arrayBuffer(), file.name);
      if (!sheets.length) throw new Error("This file is empty.");
      setImporting({ sheets, fileName: file.name });
    } catch (e) { toast.error((e as Error).message); }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function importRows(list: CandidateFields[]) {
    try {
      await db.addCandidates(id, list, nextNumber());
      toast.success(`Imported ${list.length} candidate(s).`);
      setImporting(null); data.reload();
    } catch (e) { toast.error((e as Error).message); }
  }

  async function assign(c: CandidateRow, email: string) {
    try { await db.updateCandidate(c.id, { assigned_to: email || null }); data.reload(); }
    catch (e) { toast.error((e as Error).message); }
  }

  async function exportSheet() {
    if (!t || !data.data) return;
    try {
    const done = data.data.interviews.filter((i) => i.status === "done");
    const byId = new Map(data.data.cands.map((c) => [c.id, c]));
    const buf = await exportMarkSheet(t, done.map((i) => ({
      candidate: byId.get(i.candidate_id)!.fields, interviewer: i.interviewer_name, ratings: i.ratings, notes: i.notes,
      date: i.finished_at ? new Date(i.finished_at).toLocaleDateString("en-IN") : "",
    })));
    download(`${round.data!.name} – mark sheet.xlsx`, buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    } catch (e) { toast.error((e as Error).message); }
  }

  async function start(c: CandidateRow) {
    try { const iv = await db.openInterview(c.id, me); router.push(`/interviews/${iv.id}`); }
    catch (e) { toast.error((e as Error).message); }
  }

  if (!round.data || !t) return <LoadState error={round.error} label="Loading the round…" />;
  const doneCount = (data.data?.interviews ?? []).filter((i) => i.status === "done").length;

  return (
    <div>
      <BackButton fallback="/rounds" />
      <PageHeader title={round.data.name} sub={`${t.name} · ${data.data?.cands.length ?? 0} candidate${data.data?.cands.length === 1 ? "" : "s"} · ${doneCount} interview${doneCount === 1 ? "" : "s"} scored`}>
        <input ref={fileRef} type="file" accept=".xlsx,.csv" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <Button variant="outline" onClick={() => fileRef.current?.click()}>Import from Excel</Button>
        <Button variant="outline" onClick={() => setAdding(true)}>Add candidate</Button>
        <Button variant="outline" onClick={() => router.push(`/rounds/${id}/sheet`)}>Score sheet (live)</Button>
        <Button onClick={exportSheet} disabled={!doneCount}>Download mark sheet</Button>
        {admin && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>More</DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-max">
              <DropdownMenuItem onClick={async () => {
                // Allowed after finished interviews only while the scoring rules are unchanged (checked in db).
                if (!confirm("Replace this round's questions, model answers and tasks with the latest version of its template? Scores already given stay exactly as they are.")) return;
                try { await db.refreshRoundTemplate(round.data!, doneCount > 0); toast.success("Round now uses the latest questions and tasks."); round.reload(); } catch (e) { toast.error((e as Error).message); }
              }}>Use the latest questions</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={async () => {
                if (!confirm(`Delete the round "${round.data!.name}" with all its candidates and scores? This cannot be undone.`)) return;
                try { await db.deleteRound(id); toast.success("Round deleted."); router.push("/rounds"); } catch (e) { toast.error((e as Error).message); }
              }}>Delete round</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </PageHeader>
      <ErrorNote error={data.error || team.error} />

      <div className="mb-3 max-w-sm">
        <Input placeholder="Search name, USN, branch or company" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search candidates" />
      </div>

      {data.data?.cands.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-card p-8 text-center">
          <p className="font-medium">No candidates yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Import HR&apos;s Excel or CSV list (any layout; you check the columns before import) or add people one by one. Phone numbers and emails are never imported.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">#</th><th className="px-3 py-2 font-medium">When</th><th className="px-3 py-2 font-medium">Candidate</th>
                <th className="px-3 py-2 font-medium">{t.candidateKind === "student" ? "USN · Branch" : "Company · Experience"}</th>
                <th className="px-3 py-2 font-medium">Interviewer</th><th className="w-16 px-3 py-2 text-right font-medium">Score</th><th className="px-3 py-2 font-medium">Result</th><th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, ivs, mine, panel }) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="px-3 py-2 tabular-nums text-muted-foreground">{c.number}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{c.fields.slot}</td>
                  <td className="min-w-44 px-3 py-2">
                    <button className="text-left font-medium hover:underline" onClick={() => setEditing(c)}>{c.name}</button>
                    {(c.fields.github || c.fields.resumeUrl) && (
                      <span className="flex gap-3 text-xs">
                        {c.fields.github && <a className="text-primary underline" href={c.fields.github} target="_blank" rel="noreferrer">GitHub</a>}
                        {c.fields.resumeUrl && <a className="text-primary underline" href={c.fields.resumeUrl} target="_blank" rel="noreferrer">Resume</a>}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {t.candidateKind === "student" ? [c.fields.usn, c.fields.branch].filter(Boolean).join(" · ") : [c.fields.company, c.fields.yearsExperience && `${c.fields.yearsExperience} yrs`].filter(Boolean).join(" · ")}
                  </td>
                  <td className="px-3 py-2">
                    {admin ? (
                      <NativeSelect aria-label={`Interviewer for ${c.name}`} className="h-8 w-52" value={c.assigned_to ?? ""} onChange={(e) => assign(c, e.target.value)}>
                        <option value="">Not assigned</option>
                        {team.data?.filter((m) => m.is_interviewer || m.email === c.assigned_to).map((m) => <option key={m.email} value={m.email}>{team.data!.filter((x) => x.display_name === m.display_name).length > 1 ? `${m.display_name} (${m.email.split("@")[0]})` : m.display_name}</option>)}
                      </NativeSelect>
                    ) : (c.assigned_to ? <Person name={team.data?.find((m) => m.email === c.assigned_to)?.display_name ?? c.assigned_to} email={c.assigned_to} /> : <span className="text-muted-foreground">Not assigned</span>)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{panel?.complete ? panel.total : ""}</td>
                  <td className="px-3 py-2"><ResultCell ivs={ivs} panel={panel} /></td>
                  <td className="px-3 py-2 text-right">
                    {me.is_interviewer && (
                      <Button size="sm" className="w-32" variant={mine?.status === "done" ? "outline" : "default"} onClick={() => start(c)}>
                        {mine?.status === "done" ? "Open scores" : mine?.status === "in_progress" ? "Continue" : "Start interview"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">No candidates match &ldquo;{query}&rdquo;.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <CandidateDialog
        open={adding || !!editing} kind={t.candidateKind} initial={editing}
        onClose={() => { setAdding(false); setEditing(null); }}
        onSave={async (f, number) => {
          if (editing) await db.updateCandidate(editing.id, { name: f.name, fields: f, number });
          else await db.addCandidates(id, [f], number ?? nextNumber());
          setAdding(false); setEditing(null); data.reload();
        }}
        onDelete={editing && admin ? async () => {
          if (!confirm(`Delete ${editing.name} and their scores?`)) return;
          try { await db.deleteCandidate(editing.id); setEditing(null); data.reload(); toast.success("Candidate deleted."); } catch (e) { toast.error((e as Error).message); }
        } : undefined}
      />
      {importing && <ImportDialog sheets={importing.sheets} fileName={importing.fileName} kind={t.candidateKind}
        existing={(data.data?.cands ?? []).map((c) => ({ name: c.name, usn: c.fields.usn }))} onClose={() => setImporting(null)} onImport={importRows} />}
    </div>
  );
}

function ResultCell({ ivs, panel }: { ivs: InterviewRow[]; panel: ReturnType<typeof panelSummary> | null }) {
  // The score has its own column; every status here is a badge, so all rows start at the same edge.
  if (!ivs.length) return <Badge variant="outline" className="text-muted-foreground">Not interviewed</Badge>;
  if (!panel?.complete) return <Badge variant="secondary">In progress</Badge>;
  return (
    <span className="flex items-center gap-2">
      <Badge className={panel.proceed ? "bg-pass text-pass-foreground" : "bg-muted text-foreground"}>{panel.proceed ? "Proceed" : "Not proceeding"}</Badge>
      {panel.discuss.length > 0 && <Badge variant="outline" title="Interviewers differ by 2+ on these">Discuss {panel.discuss.join(", ")}</Badge>}
    </span>
  );
}

function CandidateDialog({ open, kind, initial, onClose, onSave, onDelete }: {
  open: boolean; kind: CandidateFields["kind"]; initial: CandidateRow | null;
  onClose: () => void; onSave: (f: CandidateFields, number: number | null) => Promise<void>; onDelete?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const fields = (initial?.fields.kind ?? kind) === "student" ? STUDENT_FIELDS : EXPERIENCED_FIELDS;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{initial ? "Edit candidate" : "Add candidate"}</DialogTitle></DialogHeader>
        <form key={initial?.id ?? "new"} className="grid grid-cols-2 gap-3" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const f: CandidateFields = { kind: initial?.fields.kind ?? kind, name: String(fd.get("name")).trim() };
          for (const [k] of fields) { const v = String(fd.get(k) ?? "").trim(); if (v) (f as Record<string, string>)[k] = v; }
          const n = String(fd.get("number") ?? "").trim();
          setBusy(true);
          try { await onSave(f, n ? Number(n) : null); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
        }}>
          <div className="space-y-1.5"><Label htmlFor="c-name">Name</Label><Input id="c-name" name="name" required defaultValue={initial?.name} /></div>
          <div className="space-y-1.5"><Label htmlFor="c-num">Interview #</Label><Input id="c-num" name="number" type="number" min={1} defaultValue={initial?.number ?? ""} /></div>
          {fields.map(([k, label]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`c-${k}`}>{label}</Label>
              <Input id={`c-${k}`} name={k} defaultValue={(initial?.fields[k] as string) ?? ""} />
            </div>
          ))}
          <DialogFooter className="col-span-2 mt-2">
            {onDelete && <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={onDelete}>Delete</Button>}
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
