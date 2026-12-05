"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { db, type InterviewRow } from "@/lib/db";
import { scoreInterview, type Ratings } from "@/lib/scoring";
import type { Template, Task } from "@/lib/template";
import { candidatePack, packFileName } from "@/lib/candidate-md";
import { candidateIndex, picksFor, type Picks } from "@/lib/pick";
import { useLoad } from "@/hooks/use-load";
import { useStageTimer, fmt } from "@/hooks/use-stage-timer";
import { useMe } from "@/components/auth-gate";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { download, LoadState } from "@/components/bits";
import { BackButton, Person } from "@/components/person";
import { RichText } from "@/components/rich-text";
import { cn } from "@/lib/utils";

export default function InterviewPage() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const load = useLoad(async () => {
    const iv = await db.interview(id);
    const cand = await db.candidate(iv.candidate_id);
    const round = await db.round(cand.round_id);
    return { iv, cand, round };
  }, [id]);
  if (!load.data) return <LoadState error={load.error} label="Opening the interview…" />;
  const readOnly = load.data.iv.interviewer_email !== me.email;
  return <Cockpit key={id} {...load.data} readOnly={readOnly} />;
}

type Props = { iv: InterviewRow; cand: Awaited<ReturnType<typeof db.candidate>>; round: Awaited<ReturnType<typeof db.round>>; readOnly: boolean };

function Cockpit({ iv, cand, round, readOnly }: Props) {
  const t = round.template_snapshot;
  const minutes = useMemo(() => t.stages.map((s) => s.minutes), [t]);
  const timer = useStageTimer(iv.id, minutes, iv.current_stage ?? 0); // shortcut: on a new device the stage clock restarts from full, only the stage is restored
  const [ratings, setRatings] = useState<Ratings>(iv.ratings ?? {});
  const [stageNotes, setStageNotes] = useState<Record<string, string>>(iv.stage_notes ?? {});
  const [notes, setNotes] = useState(iv.notes ?? "");
  const [status, setStatus] = useState(iv.status);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify({ r: iv.ratings ?? {}, s: iv.stage_notes ?? {}, n: iv.notes ?? "" }));
  const [saveError, setSaveError] = useState(false);
  const [retry, setRetry] = useState(0);
  const stage = t.stages[timer.stage];
  // This candidate's own questions and tasks (neighbours in the queue get different ones).
  const picks = useMemo(() => t.stages.map((s) => picksFor(t, s.id, round.id, candidateIndex(cand))), [t, round.id, cand]);
  // One file per stage: you send the coding problem in the coding stage and the build task in the build stage.
  const downloadTask = (task: Task) => download(packFileName(cand.name, task.title), candidatePack(t, [task], cand.name), "text/markdown");
  const score = scoreInterview(t, ratings);
  const currentJson = JSON.stringify({ r: ratings, s: stageNotes, n: notes });
  const saving = currentJson !== savedJson;

  // Autosave 700 ms after the last change; after a failure it retries every 5 s until it gets through.
  useEffect(() => {
    if (readOnly || currentJson === savedJson) return;
    const h = setTimeout(() => {
      db.saveInterview(iv.id, { ratings, stage_notes: stageNotes, notes, total: score.total, proceed: score.complete ? score.proceed : null })
        .then(() => { setSavedJson(currentJson); setSaveError(false); }, (e: Error) => {
          if (!saveError) toast.error(`Not saved: ${e.message}`); // one toast, not one per retry
          setSaveError(true); setRetry((n) => n + 1);
        });
    }, saveError ? 5000 : 700);
    return () => clearTimeout(h);
  }, [currentJson, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // Warn before closing the tab while changes are not saved yet.
  useEffect(() => {
    if (readOnly || !saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving, readOnly]);

  // The admin Overview shows which stage each live interview is in.
  useEffect(() => {
    if (readOnly || status !== "in_progress") return;
    db.saveInterview(iv.id, { current_stage: timer.stage }).catch(() => {}); // shortcut: a missed update only leaves the Overview stage label stale until the next stage change
  }, [timer.stage, status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function startOrResume() {
    timer.start();
    if (status !== "not_started" || readOnly) return;
    try { await db.saveInterview(iv.id, { status: "in_progress", started_at: new Date().toISOString(), current_stage: timer.stage }); setStatus("in_progress"); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function finish() {
    if (!score.complete) { toast.error("Rate every criterion before finishing."); return; }
    try {
      await db.saveInterview(iv.id, { status: "done", finished_at: new Date().toISOString(), ratings, stage_notes: stageNotes, notes, total: score.total, proceed: score.proceed });
      timer.pause();
      setStatus("done"); setSavedJson(currentJson); setSaveError(false);
      toast.success(`Saved: ${score.total}/100 · ${score.proceed ? "Proceed" : score.label}`);
    } catch (e) { toast.error(`Not finished: ${(e as Error).message}`); }
  }
  async function reopen() {
    try { await db.saveInterview(iv.id, { status: "in_progress" }); setStatus("in_progress"); }
    catch (e) { toast.error((e as Error).message); }
  }

  const f = cand.fields;
  const facts = f.kind === "student" ? [f.usn, f.branch, f.college, f.semester && `Sem ${f.semester}`] : [f.company, f.currentRole, f.yearsExperience && `${f.yearsExperience} yrs`, f.noticePeriod && `Notice ${f.noticePeriod}`];

  return (
    <div className="space-y-5">
      {/* Who */}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <BackButton fallback={`/rounds/${round.id}`} />
        <Link href={`/rounds/${round.id}`} className="text-sm text-muted-foreground hover:underline">{round.name}</Link>
        <h1 className="text-2xl font-semibold tracking-tight">{cand.number ? `#${cand.number} ` : ""}{cand.name}</h1>
        <span className="text-muted-foreground">{facts.filter(Boolean).join(" · ")}</span>
        {f.github && <a href={f.github} target="_blank" rel="noreferrer" className="text-sm text-primary underline">GitHub</a>}
        {f.linkedin && <a href={f.linkedin} target="_blank" rel="noreferrer" className="text-sm text-primary underline">LinkedIn</a>}
        {f.resumeUrl && <a href={f.resumeUrl} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Resume</a>}
        {readOnly && <span className="rounded bg-muted px-2 py-0.5 text-sm"><Person name={iv.interviewer_name} email={iv.interviewer_email} />&apos;s interview – you can look, but only they can change these scores</span>}
      </div>

      <TimeRibbon t={t} timer={timer} onStart={startOrResume} begun={status !== "not_started"} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] [&>*]:min-w-0">
        <StageContent t={t} stageId={stage.id} picks={picks[timer.stage]} onDownload={downloadTask} />
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <ScorePanel t={t} stageIndex={timer.stage} ratings={ratings} readOnly={readOnly || status === "done"} onRate={(c, v) => setRatings((r) => ({ ...r, [c]: v }))} />
          <section className="rounded-lg border bg-card p-4">
            <label htmlFor="stage-notes" className="text-sm font-medium">Notes for {stage.name}</label>
            <Textarea id="stage-notes" rows={3} className="mt-2" readOnly={readOnly || status === "done"} value={stageNotes[stage.id] ?? ""}
              onChange={(e) => setStageNotes((n) => ({ ...n, [stage.id]: e.target.value }))} placeholder="What they said, hints given, red flags" />
            <label htmlFor="overall-notes" className="mt-3 block text-sm font-medium">Overall notes (goes to the mark sheet)</label>
            <Textarea id="overall-notes" rows={2} className="mt-2" readOnly={readOnly || status === "done"} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </section>
          <section className="rounded-lg border bg-card p-4">
            <ResultLine score={score} />
            {!readOnly && (status === "done"
              ? <div className="mt-3 flex items-center justify-between text-sm"><span className="text-pass font-medium">Interview finished and saved.</span>
                  <Button variant="ghost" size="sm" onClick={reopen}>Edit scores</Button></div>
              : <Button className="mt-3 w-full" onClick={finish}>Finish interview and save scores</Button>)}
            {!readOnly && <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">{saveError ? "Not saved – retrying every 5 seconds. Keep this tab open." : saving ? "Saving…" : "All changes saved"}</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}

/** The one bold element: stages laid out to scale, with the clock for the current one. */
function TimeRibbon({ t, timer, onStart, begun }: { t: Template; timer: ReturnType<typeof useStageTimer>; onStart: () => void; begun: boolean }) {
  const total = t.stages.reduce((n, s) => n + s.minutes, 0);
  const cur = t.stages[timer.stage];
  const over = timer.stageLeft < 0, warn = !over && timer.stageLeft < 60000;
  const pct = Math.min(100, (timer.stageElapsed / (cur.minutes * 60000)) * 100);
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div>
          <div className="text-sm text-muted-foreground">Stage {timer.stage + 1} of {t.stages.length}</div>
          <div className="text-lg font-semibold">{cur.name}</div>
        </div>
        <div className={cn("font-mono text-5xl font-semibold tabular-nums leading-none", over ? "text-over" : warn ? "text-now-text" : "text-foreground")}
          role="timer" aria-label={`Stage time ${over ? "over by" : "left"} ${fmt(Math.abs(timer.stageLeft))}`}>
          {fmt(timer.stageLeft)}
        </div>
        <div className="text-sm text-muted-foreground">Interview left<div className="font-mono text-xl tabular-nums text-foreground">{fmt(timer.totalLeft)}</div></div>
        <div className="ml-auto flex flex-wrap gap-2">
          {timer.running ? <Button variant="outline" onClick={timer.pause}>Pause</Button> : <Button onClick={onStart}>{!(timer.started || begun) ? "Start interview" : timer.stageElapsed === 0 ? `Start stage ${timer.stage + 1}` : "Resume"}</Button>}
          <Button variant="outline" onClick={() => timer.goTo(timer.stage - 1)} disabled={timer.stage === 0}>Previous</Button>
          <Button onClick={() => timer.goTo(timer.stage + 1)} disabled={timer.stage === t.stages.length - 1}>Next stage</Button>
        </div>
      </div>
      <ol className="mt-4 flex gap-1" aria-label="Interview stages">
        {t.stages.map((s, i) => (
          <li key={s.id} style={{ flexGrow: s.minutes }} className="min-w-0 basis-0">
            <button onClick={() => timer.goTo(i)} aria-current={i === timer.stage ? "step" : undefined}
              className={cn("relative block w-full overflow-hidden rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                i < timer.stage ? "bg-accent text-accent-foreground" : i === timer.stage ? "bg-now text-now-foreground font-semibold" : "bg-muted text-muted-foreground hover:bg-secondary")}>
              {i === timer.stage && <span className="absolute inset-y-0 left-0 bg-black/10" style={{ width: `${pct}%` }} aria-hidden />}
              <span className="relative block truncate">{i + 1}. {s.name}</span>
              <span className="relative block opacity-80">{s.minutes} min</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">{total} minutes in total. The clock beeps once when a stage runs out. Next stage stops the clock – press Start when that stage begins.</p>
    </section>
  );
}

function StageContent({ t, stageId, picks, onDownload }: { t: Template; stageId: string; picks: Picks; onDownload: (task: Task) => void }) {
  const stage = t.stages.find((s) => s.id === stageId)!;
  const { questions, task } = picks;
  const crit = (id: string) => t.criteria.find((c) => c.id === id);
  return (
    <div className="min-w-0 space-y-4">{/* min-w-0: long code lines scroll inside their box instead of widening the page on phones */}
      <section className="rounded-lg border-l-4 border-primary bg-card p-4">
        <h2 className="font-semibold">How to run this stage</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">{stage.guide.map((g, i) => <li key={i}>{g}</li>)}</ul>
      </section>

      {task && <TaskCard task={task} minutes={stage.minutes} onDownload={() => onDownload(task)} />}

      {questions.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Questions <span className="font-normal text-muted-foreground">– {questions.length < picks.poolSize ? `${questions.length} of ${picks.poolSize}, picked for this candidate` : "pick a few"}; open the model answer when you need it</span></h2>
          <ul className="space-y-2">
            {questions.map((q) => (
              <li key={q.id} className="rounded-lg border bg-card">
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-3">
                    <span className="mt-0.5 rounded bg-secondary px-1.5 text-xs font-medium" title={crit(q.criterion)?.name}>{q.criterion}</span>
                    <span className="flex-1">{q.question}</span>
                    <span className="text-xs text-primary group-open:hidden">Model answer</span>
                  </summary>
                  <div className="border-t bg-accent/40 px-4 py-3 text-[15px]"><RichText text={q.answer} /></div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TaskCard({ task, minutes, onDownload }: { task: Task; minutes: number; onDownload: () => void }) {
  const [show, setShow] = useState(false);
  // Group solutions by approach: "1. Brute force" with its Python and JavaScript side by side.
  const approaches = [...new Set(task.solutions.map((s) => s.approach))];
  const list = (title: string, items: string[], ordered = false) => items.length > 0 && (
    <div><h4 className="text-sm font-medium">{title}</h4>
      {ordered ? <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ol>
        : <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>}</div>
  );
  return (
    <section className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div>
          <h3 className="font-semibold">{task.title}</h3>
          <p className="text-sm text-muted-foreground">{task.kind === "coding" ? "Live coding – Google allowed, no AI" : "Build task – AI tools allowed"} · {minutes} min · picked for this candidate (the next candidate gets a different one)</p>
        </div>
        <Button size="sm" variant="outline" onClick={onDownload} title="This task as a file, with the time for this stage – send it to the candidate">Download for candidate (.md)</Button>
      </div>
      <div className="space-y-4 p-4">
        {task.rules && <RichText text={task.rules} className="text-sm text-muted-foreground" />}
        <RichText text={task.brief} className="text-[15px]" />
        {task.examples.length > 0 && (
          <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-[13px]">{task.examples.map((e) => `${e.input}  →  ${e.output}`).join("\n")}</pre>
        )}
        {task.data && <div><h4 className="text-sm font-medium">Sample data (also in the file)</h4><pre className="mt-1 max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-[13px]">{task.data}</pre></div>}
        {list("Look for", task.lookFor)}
        {list("Hints, in this order (count them)", task.hints, true)}
        {list("Ask afterwards", task.followUps)}
        {task.solutions.length > 0 && (
          <div>
            <Button size="sm" variant="ghost" className="px-0 text-primary" onClick={() => setShow((s) => !s)} aria-expanded={show}>{show ? "Hide solutions" : `Show solutions (${approaches.length} ${approaches.length === 1 ? "way" : "ways"})`}</Button>
            {show && approaches.map((a) => (
              <div key={a} className="mt-3 rounded-md border p-3">
                {a && <h4 className="font-medium">{a}</h4>}
                {task.solutions.find((s) => s.approach === a)?.explain && <RichText text={task.solutions.find((s) => s.approach === a)!.explain} className="mt-1 text-sm text-muted-foreground" />}
                <div className="mt-2 grid gap-3 [&>*]:min-w-0">
                  {task.solutions.filter((s) => s.approach === a).map((s) => (
                    <div key={s.language}>
                      <div className="text-xs font-medium text-muted-foreground">{s.language}</div>
                      {s.language === "Plan" ? <RichText text={s.code} className="mt-1 rounded-md border bg-muted/40 p-4 text-[15px]" />
                        : <pre className="mt-1 overflow-x-auto rounded-md bg-foreground p-3 font-mono text-[13px] leading-relaxed text-background">{s.code}</pre>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ScorePanel({ t, stageIndex, ratings, readOnly, onRate }: { t: Template; stageIndex: number; ratings: Ratings; readOnly: boolean; onRate: (c: string, v: number) => void }) {
  const stageCriteria = t.stages[stageIndex].criteria;
  // First stage that scores a criterion; -1 = not tied to a stage (e.g. communication), open the whole interview.
  // A later stage's skills are locked until you reach it, so nobody scores what they have not seen yet; earlier ones stay open to fix mistakes.
  const first = (id: string) => t.stages.findIndex((s) => s.criteria.includes(id));
  const rank = (id: string) => (stageCriteria.includes(id) ? 0 : first(id) > stageIndex ? 2 : 1);
  const order = [...t.criteria].sort((a, b) => rank(a.id) - rank(b.id));
  const [open, setOpen] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  return (
    <section className="rounded-lg border bg-card">
      <div className="flex items-baseline justify-between border-b px-4 py-3">
        <h2 className="flex items-center gap-1.5 font-semibold">Score
          <button type="button" onClick={() => setInfo((v) => !v)} aria-expanded={info} aria-label="What the yellow rows mean"
            className="flex size-6 items-center justify-center rounded-full border text-xs font-semibold text-muted-foreground hover:bg-muted">i</button>
        </h2>
        <span className="text-xs text-muted-foreground">1 Poor · 3 Good · 5 Excellent</span>
      </div>
      {info && (
        <p className="border-b bg-muted/50 px-4 py-2.5 text-sm">
          <span className="font-medium">Yellow = skills for this stage.</span> Score them now. Skills of later stages are greyed out until you reach that stage.
          Skills from earlier stages stay open so you can fix a score, and &ldquo;whole interview&rdquo; skills can be scored any time. Click a skill&apos;s name to see what 1, 3 and 5 mean.
        </p>
      )}
      <ul className="divide-y">
        {order.map((c) => {
          const here = stageCriteria.includes(c.id), at = first(c.id), locked = at > stageIndex;
          const when = here ? "this stage" : at === -1 ? "whole interview" : locked ? `unlocks in stage ${at + 1}` : `stage ${at + 1}`;
          return (
            <li key={c.id} className={cn("px-4 py-2.5", here && "bg-now-soft shadow-[inset_3px_0_0_var(--now)]", locked && "opacity-60")}>
              <div className="flex items-center gap-2">
                <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                  <span className="text-sm font-medium">{c.id} {c.name}</span>
                  <span className="block text-xs text-muted-foreground">{c.group} · weight {c.weight} · <span className={here ? "font-medium text-foreground" : undefined}>{when}</span></span>
                </button>
                <div role="radiogroup" aria-label={`${c.id} ${c.name}`} className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} role="radio" aria-checked={ratings[c.id] === n} disabled={readOnly || locked} title={locked ? `Opens when you reach stage ${at + 1}` : undefined} onClick={() => onRate(c.id, n)}
                      className={cn("size-10 rounded-md border text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed",
                        ratings[c.id] === n ? (n === 1 ? "border-over bg-over text-over-foreground" : "border-primary bg-primary text-primary-foreground") : "bg-card hover:bg-muted")}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              {open === c.id && (
                <dl className="mt-2 grid gap-1 text-xs">
                  <div><dt className="inline font-semibold">1 · </dt><dd className="inline">{c.poor}</dd></div>
                  <div><dt className="inline font-semibold">3 · </dt><dd className="inline">{c.good}</dd></div>
                  <div><dt className="inline font-semibold">5 · </dt><dd className="inline">{c.excellent}</dd></div>
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ResultLine({ score }: { score: ReturnType<typeof scoreInterview> }) {
  if (!score.complete) return <p className="text-sm text-muted-foreground">Rate all criteria to see the total and the decision.</p>;
  return (
    <div>
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-3xl font-semibold tabular-nums">{score.total}</span><span className="text-muted-foreground">/ 100</span>
        <span className={cn("ml-auto rounded-md px-2 py-0.5 text-sm font-semibold", score.proceed ? "bg-pass text-pass-foreground" : "bg-muted")}>{score.proceed ? "Proceed to final round" : `Not proceeding · ${score.label}`}</span>
      </div>
      {!score.proceed && <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">{score.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
    </div>
  );
}
