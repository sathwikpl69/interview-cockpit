"use client";
import { useState } from "react";
import type { Question, Task, Template } from "@/lib/template";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { NativeSelect } from "./bits";

// Form editor for a template. Edits a copy and hands the whole new template back; the page turns it into JSON,
// so the form and the Advanced (JSON) tab always show the same thing. Pass rule and ids are left to Advanced.

type Props = { t: Template; onChange: (t: Template) => void };

export function TemplateForm({ t, onChange }: Props) {
  const edit = (fn: (d: Template) => void) => { const d = structuredClone(t); fn(d); onChange(d); };
  const newId = (prefix: string, taken: string[]) => { let n = taken.length + 1; while (taken.includes(`${prefix}${n}`)) n++; return `${prefix}${n}`; };

  return (
    <div className="space-y-4">
      <Section title="Basics" open>
        <Field label="Name"><Input value={t.name} onChange={(e) => edit((d) => { d.name = e.target.value; })} /></Field>
        <Field label="Summary (shown on the template page)"><Textarea rows={2} value={t.summary} onChange={(e) => edit((d) => { d.summary = e.target.value; })} /></Field>
      </Section>

      <Section title={`Stages (${t.stages.length}) – names, minutes, how to run each`}>
        {t.stages.map((s, i) => (
          <Card key={s.id} title={`${i + 1}. ${s.name}`}>
            <div className="grid gap-3 sm:grid-cols-[1fr_8rem_12rem] [&>*]:min-w-0">
              <Field label="Name"><Input value={s.name} onChange={(e) => edit((d) => { d.stages[i].name = e.target.value; })} /></Field>
              <Field label="Minutes"><Input type="number" min={1} value={s.minutes} onChange={(e) => edit((d) => { d.stages[i].minutes = Number(e.target.value) || 1; })} /></Field>
              <Field label="Questions per candidate"><Input type="number" min={0} value={s.questionsPerCandidate || ""} placeholder="All" title="Leave empty or 0 to show every question in this stage" onChange={(e) => edit((d) => { d.stages[i].questionsPerCandidate = Math.max(0, Number(e.target.value) || 0); })} /></Field>
            </div>
            <Lines label="How to run this stage (one point per line)" value={s.guide} onChange={(v) => edit((d) => { d.stages[i].guide = v; })} />
            <div className="space-y-1.5 text-sm"><span className="block font-medium">Skills scored in this stage</span>
              <div className="flex flex-wrap gap-3">
                {t.criteria.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-1.5 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={s.criteria.includes(c.id)}
                      onChange={(e) => edit((d) => { d.stages[i].criteria = e.target.checked ? [...s.criteria, c.id] : s.criteria.filter((x) => x !== c.id); })} />
                    {c.id} {c.name}
                  </label>
                ))}
              </div>
            </div>
          </Card>
        ))}
        <p className="text-sm text-muted-foreground">To add, remove or reorder stages, use the Advanced tab.</p>
      </Section>

      <Section title={`Questions (${t.questions.length})`}>
        {t.stages.map((s) => {
          const list = t.questions.map((q, i) => [q, i] as const).filter(([q]) => q.stage === s.id);
          return (
            <div key={s.id} className="space-y-2">
              <h4 className="font-medium">{s.name} <span className="font-normal text-muted-foreground">({list.length})</span></h4>
              {list.map(([q, i]) => (
                <QuestionCard key={q.id} q={q} t={t} onChange={(nq) => edit((d) => { d.questions[i] = nq; })}
                  onDelete={() => { if (confirm("Delete this question?")) edit((d) => { d.questions.splice(i, 1); }); }} />
              ))}
              <Button size="sm" variant="outline" onClick={() => edit((d) => {
                d.questions.push({ id: newId("q", t.questions.map((x) => x.id)), stage: s.id, criterion: s.criteria[0] ?? t.criteria[0].id, topic: "", candidates: [], question: "New question", answer: "Listen for (any words are fine):\n• \n\nA good answer can also sound like:\n• \n\nWeak answer:\n• " });
              })}>Add a question to {s.name}</Button>
            </div>
          );
        })}
      </Section>

      <Section title={`Coding and build tasks (${t.tasks.length})`}>
        {t.tasks.map((k, i) => (
          <TaskEditor key={k.id} k={k} t={t} onChange={(nk) => edit((d) => { d.tasks[i] = nk; })}
            onDelete={() => { if (confirm(`Delete "${k.title}"?`)) edit((d) => { d.tasks.splice(i, 1); }); }} />
        ))}
        <Button size="sm" variant="outline" onClick={() => edit((d) => {
          const stage = t.stages.find((s) => t.tasks.some((x) => x.stage === s.id)) ?? t.stages[0];
          d.tasks.push({ id: newId("p", t.tasks.map((x) => x.id)), stage: stage.id, kind: "coding", title: "New task", minutes: stage.minutes, rules: "", brief: "Describe the task.", data: "", examples: [], constraints: [], lookFor: [], hints: [], followUps: [], solutions: [], preview: "" });
        })}>Add a task</Button>
      </Section>

      <Section title={`Skills and scoring (${t.criteria.length}) – weights must add up to 100`}>
        {t.criteria.map((c, i) => (
          <Card key={c.id} title={`${c.id} ${c.name} · weight ${c.weight}`}>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_8rem] [&>*]:min-w-0">
              <Field label="Name"><Input value={c.name} onChange={(e) => edit((d) => { d.criteria[i].name = e.target.value; })} /></Field>
              <Field label="Group"><Input value={c.group} onChange={(e) => edit((d) => { d.criteria[i].group = e.target.value; })} /></Field>
              <Field label="Weight"><Input type="number" min={1} value={c.weight} onChange={(e) => edit((d) => { d.criteria[i].weight = Number(e.target.value) || 0; })} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
              <Field label="1 – Poor looks like"><Textarea rows={3} value={c.poor} onChange={(e) => edit((d) => { d.criteria[i].poor = e.target.value; })} /></Field>
              <Field label="3 – Good looks like"><Textarea rows={3} value={c.good} onChange={(e) => edit((d) => { d.criteria[i].good = e.target.value; })} /></Field>
              <Field label="5 – Excellent looks like"><Textarea rows={3} value={c.excellent} onChange={(e) => edit((d) => { d.criteria[i].excellent = e.target.value; })} /></Field>
            </div>
          </Card>
        ))}
        <p className="text-sm text-muted-foreground">Weights now add up to {t.criteria.reduce((n, c) => n + c.weight, 0)}. The pass rule is in the Advanced tab.</p>
      </Section>
    </div>
  );
}

function QuestionCard({ q, t, onChange, onDelete }: { q: Question; t: Template; onChange: (q: Question) => void; onDelete: () => void }) {
  return (
    <Card title={q.question} onDelete={onDelete}>
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem] [&>*]:min-w-0">
        <Field label="Question"><Textarea rows={2} value={q.question} onChange={(e) => onChange({ ...q, question: e.target.value })} /></Field>
        <Field label="Skill it scores">
          <NativeSelect value={q.criterion} onChange={(e) => onChange({ ...q, criterion: e.target.value })}>
            {t.criteria.map((c) => <option key={c.id} value={c.id}>{c.id} {c.name}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Model answer – what to listen for, other ways it can sound, what a weak answer sounds like">
        <Textarea rows={8} value={q.answer} onChange={(e) => onChange({ ...q, answer: e.target.value })} />
      </Field>
    </Card>
  );
}

function TaskEditor({ k, t, onChange, onDelete }: { k: Task; t: Template; onChange: (k: Task) => void; onDelete: () => void }) {
  const set = (patch: Partial<Task>) => onChange({ ...k, ...patch });
  const sol = (i: number, patch: Partial<Task["solutions"][number]>) => set({ solutions: k.solutions.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <Card title={`${k.title} · ${t.stages.find((s) => s.id === k.stage)?.name ?? k.stage}`} onDelete={onDelete}>
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem_10rem] [&>*]:min-w-0">
        <Field label="Title"><Input value={k.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Stage">
          <NativeSelect value={k.stage} onChange={(e) => set({ stage: e.target.value })}>{t.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</NativeSelect>
        </Field>
        <Field label="Kind">
          <NativeSelect value={k.kind} onChange={(e) => set({ kind: e.target.value as Task["kind"] })}>
            <option value="coding">Coding – no AI</option><option value="build">Build – AI allowed</option>
          </NativeSelect>
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">Each candidate gets one task from each stage, so add several tasks to a stage to give neighbours different ones.</p>
      <Field label="Rules (shown to the candidate)"><Textarea rows={3} value={k.rules} onChange={(e) => set({ rules: e.target.value })} /></Field>
      <Field label="The task (shown to the candidate)"><Textarea rows={6} value={k.brief} onChange={(e) => set({ brief: e.target.value })} /></Field>
      <Lines label="Examples, one per line: input → output" value={k.examples.map((e) => `${e.input} → ${e.output}`)} mono
        onChange={(v) => set({ examples: v.map((l) => { const [input, ...rest] = l.split("→"); return { input: input.trim(), output: rest.join("→").trim(), explanation: "" }; }) })} />
      <Lines label="Constraints (shown to the candidate)" value={k.constraints} mono onChange={(v) => set({ constraints: v })} />
      <Field label="Sample data for the candidate (optional)"><Textarea rows={4} className="font-mono text-[13px]" value={k.data} onChange={(e) => set({ data: e.target.value })} /></Field>
      <div className="grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        <Lines label="Look for (interviewer only)" value={k.lookFor} onChange={(v) => set({ lookFor: v })} />
        <Lines label="Hints, in order" value={k.hints} onChange={(v) => set({ hints: v })} />
        <Lines label="Ask afterwards" value={k.followUps} onChange={(v) => set({ followUps: v })} />
      </div>
      <div className="space-y-2">
        <h5 className="text-sm font-medium">Solutions (interviewer only)</h5>
        {k.solutions.map((s, i) => (
          <div key={i} className="space-y-2 rounded-md border p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto] [&>*]:min-w-0">
              <Input aria-label="Approach" placeholder="Approach, e.g. 1. Brute force – O(n²)" value={s.approach} onChange={(e) => sol(i, { approach: e.target.value })} />
              <Input aria-label="Language" placeholder="Python" value={s.language} onChange={(e) => sol(i, { language: e.target.value })} />
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => set({ solutions: k.solutions.filter((_, j) => j !== i) })}>Remove</Button>
            </div>
            <Input aria-label="Explanation" placeholder="One line on how it works" value={s.explain} onChange={(e) => sol(i, { explain: e.target.value })} />
            <Textarea aria-label="Code" rows={8} spellCheck={false} className="font-mono text-[13px]" value={s.code} onChange={(e) => sol(i, { code: e.target.value })} />
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => set({ solutions: [...k.solutions, { approach: "", language: "Python", explain: "", code: "", run: "", output: "" }] })}>Add a solution</Button>
      </div>
      <Field label="Preview of a finished app – HTML page, interviewer only (optional)">
        <Textarea rows={5} spellCheck={false} className="font-mono text-[13px]" placeholder="<!doctype html>…" value={k.preview} onChange={(e) => set({ preview: e.target.value })} />
      </Field>
    </Card>
  );
}

function Section({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-lg border bg-card">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{title}</summary>
      <div className="space-y-3 border-t p-4">{children}</div>
    </details>
  );
}

function Card({ title, onDelete, children }: { title: string; onDelete?: () => void; children: React.ReactNode }) {
  return (
    <details className="rounded-md border bg-background/40">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        {onDelete && <Button size="sm" variant="ghost" className="text-destructive" onClick={(e) => { e.preventDefault(); onDelete(); }}>Delete</Button>}
      </summary>
      <div className="space-y-3 border-t p-3">{children}</div>
    </details>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  // The label wraps its one control, so clicking the text focuses the field.
  return <label className="block space-y-1.5 text-sm"><span className="block font-medium">{label}</span>{children}</label>;
}

// Re-mounts when the list changes elsewhere (e.g. the Advanced tab), so the box never shows stale text.
const Lines = (p: { label: string; value: string[]; onChange: (v: string[]) => void; mono?: boolean }) => <LinesBox key={p.value.join("\n")} {...p} />;

/** A list edited as text, one item per line. Saved when you leave the box, so typing a new line does not jump. */
function LinesBox({ label, value, onChange, mono }: { label: string; value: string[]; onChange: (v: string[]) => void; mono?: boolean }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <Field label={label}>
      <Textarea rows={Math.min(8, Math.max(3, value.length + 1))} className={mono ? "font-mono text-[13px]" : undefined} value={text}
        onChange={(e) => setText(e.target.value)} onBlur={() => onChange(text.split("\n").map((l) => l.trim()).filter(Boolean))} />
    </Field>
  );
}
