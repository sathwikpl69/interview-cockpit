"use client";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { db, type TemplateRow } from "@/lib/db";
import { totalMinutes, validateTemplate, type Template } from "@/lib/template";
import { useLoad } from "@/hooks/use-load";
import { useMode } from "@/components/auth-gate";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, download, LoadState } from "@/components/bits";
import { BackButton } from "@/components/person";
import { RichText } from "@/components/rich-text";
import { TaskCard } from "@/components/task-card";
import { TemplateForm } from "@/components/template-form";

export default function TemplatePage() {
  const { id } = useParams<{ id: string }>();
  const row = useLoad(() => db.template(id), [id]);
  if (!row.data) return <LoadState error={row.error} label="Loading the template…" />;
  // Re-mount the editor whenever a fresh copy is loaded (after save).
  return <Editor key={row.data.updated_at} row={row.data} reload={row.reload} />;
}

function Editor({ row: data, reload }: { row: TemplateRow; reload: () => void }) {
  const id = data.id;
  const router = useRouter();
  const admin = useMode().mode === "admin";
  // The ready-made template follows the code (see db.templates), so edits to it would be lost: edit a copy instead.
  const editable = admin && data.source !== "builtin";
  const [text, setText] = useState(() => JSON.stringify(data.content, null, 2));
  const [checked, setChecked] = useState(data.checked);
  const [saving, setSaving] = useState(false);

  const parsed = useMemo(() => {
    try { return validateTemplate(JSON.parse(text)); } catch (e) { return { ok: false as const, errors: [`Not valid JSON: ${(e as Error).message}`] }; }
  }, [text]);

  const preview: Template = parsed.ok ? parsed.template : data.content;
  // The form keeps its own copy, so it still works while the template is briefly invalid (e.g. weights not yet at 100).
  const [formT, setFormT] = useState<Template>(data.content);
  const fromForm = (next: Template) => { setFormT(next); setText(JSON.stringify(next, null, 2)); };
  const fromJson = (value: string) => {
    setText(value);
    try { const v = validateTemplate(JSON.parse(value)); if (v.ok) setFormT(v.template); } catch { /* shown in the error list */ }
  };
  async function makeCopy() {
    try { const copy = await db.saveTemplate({ content: { ...data.content, name: `${data.content.name} (copy)` }, source: "manual", checked: false }); router.push(`/templates/${copy.id}`); }
    catch (e) { toast.error((e as Error).message); }
  }
  const dirty = text !== JSON.stringify(data.content, null, 2) || checked !== data.checked;

  async function save() {
    if (!parsed.ok) return;
    setSaving(true);
    try { await db.saveTemplate({ id, content: parsed.template, checked }); toast.success("Template saved."); reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  }

  return (
    <div>
      <BackButton fallback="/templates" />
      <PageHeader title={preview.name} sub={`${preview.stages.length} stages · ${totalMinutes(preview)} min · ${preview.candidateKind === "student" ? "students / freshers" : "experienced candidates"}`}>
        <Button variant="outline" onClick={() => download(`${preview.name}.json`, text, "application/json")}>Download as file</Button>
        {admin && data.source !== "builtin" && (
          <Button variant="ghost" className="text-destructive" onClick={async () => {
            if (!confirm("Delete this template? Rounds already using it keep their own copy.")) return;
            try { await db.deleteTemplate(id); router.push("/templates"); } catch (e) { toast.error((e as Error).message); }
          }}>Delete</Button>
        )}
      </PageHeader>

      {admin && !editable && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
          <span className="flex-1">This is the ready-made template. It cannot be changed here, so it stays a safe backup. To change questions or tasks, make your own copy.</span>
          <Button onClick={makeCopy}>Make an editable copy</Button>
        </div>
      )}
      {editable && <div className="mb-5 flex flex-wrap items-center gap-4 rounded-lg border bg-card px-4 py-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          I have read every question, answer and solution, and this template is correct
        </label>
        <Button className="ml-auto" onClick={save} disabled={!parsed.ok || !dirty || saving}>{saving ? "Saving…" : "Save"}</Button>
      </div>}
      {!data.checked && data.source === "ai" && (
        <p className="mb-4 rounded-md bg-now-soft px-3 py-2 text-sm text-now-text shadow-[inset_3px_0_0_var(--now)]">Made with AI. AI can be wrong – check the model answers and run the coding solutions before ticking the box above.</p>
      )}

      {editable && !parsed.ok && <ul role="alert" className="mb-3 list-disc rounded-md border border-destructive/30 bg-destructive/5 py-2 pl-8 pr-3 text-sm text-destructive">{parsed.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>}
      <Tabs defaultValue="preview">
        <TabsList><TabsTrigger value="preview">Preview</TabsTrigger>{editable && <><TabsTrigger value="form">Edit</TabsTrigger><TabsTrigger value="edit">Advanced (JSON)</TabsTrigger></>}</TabsList>
        <TabsContent value="preview" className="mt-4 space-y-6"><Preview t={preview} /></TabsContent>
        {editable && <TabsContent value="form" className="mt-4">
          <p className="mb-3 text-sm text-muted-foreground">Open a section, change what you need, then press Save at the top. Changes are checked as you type.</p>
          <TemplateForm t={formT} onChange={fromForm} />
        </TabsContent>}
        {editable && <TabsContent value="edit" className="mt-4">
          <p className="mb-2 text-sm text-muted-foreground">For advanced changes (adding stages, the pass rule, ids). The same template as the Edit tab, as JSON.</p>
          <textarea aria-label="Template JSON" spellCheck={false} value={text} onChange={(e) => fromJson(e.target.value)}
            className="h-[70vh] w-full rounded-lg border bg-card p-3 font-mono text-[13px] leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </TabsContent>}
      </Tabs>
    </div>
  );
}

function Preview({ t }: { t: Template }) {
  return (
    <>
      {t.summary && <p className="max-w-3xl">{t.summary}</p>}
      <section>
        <h2 className="mb-2 font-semibold">Stages</h2>
        <ol className="divide-y rounded-lg border bg-card">
          {t.stages.map((s, i) => (
            <li key={s.id} className="flex gap-4 px-4 py-2.5">
              <span className="w-14 shrink-0 tabular-nums text-muted-foreground">{s.minutes} min</span>
              <span className="flex-1"><span className="font-medium">{i + 1}. {s.name}</span><span className="block text-sm text-muted-foreground">Scores {s.criteria.join(", ") || "–"}</span></span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Scoring</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left"><tr><th className="px-3 py-2">Criterion</th><th className="px-3 py-2">Weight</th><th className="px-3 py-2">1 – Poor</th><th className="px-3 py-2">3 – Good</th><th className="px-3 py-2">5 – Excellent</th></tr></thead>
            <tbody>{t.criteria.map((c) => (
              <tr key={c.id} className="border-b align-top last:border-0">
                <td className="px-3 py-2 font-medium">{c.id} {c.name}<span className="block text-xs font-normal text-muted-foreground">{c.group}</span></td>
                <td className="px-3 py-2 tabular-nums">{c.weight}</td><td className="px-3 py-2">{c.poor}</td><td className="px-3 py-2">{c.good}</td><td className="px-3 py-2">{c.excellent}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm">
          <span className="font-medium">Proceeds when:</span> total ≥ {t.passRule.minTotal}
          {t.passRule.minimums.map((m) => `, ${m.criterion} ≥ ${m.min}`).join("")}
          {t.passRule.averageMinimums.map((a) => `, ${a.label} average (${a.criteria.join(", ")}) ≥ ${a.min}`).join("")}
          {t.passRule.noRatingOf1 ? ", and no criterion rated 1." : "."} Labels: 80+ Strong yes · 70–79 Yes · 60–69 Hold · below 60 No.
        </p>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Questions ({t.questions.length}) and tasks ({t.tasks.length})</h2>
        {t.stages.map((s) => {
          const qs = t.questions.filter((q) => q.stage === s.id), ks = t.tasks.filter((k) => k.stage === s.id);
          if (!qs.length && !ks.length) return null;
          return (
            <div key={s.id} className="mb-4">
              <h3 className="mb-1 text-sm font-medium text-muted-foreground">{s.name}</h3>
              <ul className="space-y-1.5">
                {ks.map((k) => (
                  <li key={k.id} className="rounded-md border bg-card px-3 py-2">
                    <details><summary className="cursor-pointer"><span className="font-medium">{k.title}</span> <span className="text-sm text-muted-foreground">· {k.kind === "coding" ? "coding, no AI" : "build, AI allowed"} · {new Set(k.solutions.map((x) => x.approach)).size} way(s) to solve{k.preview ? " · with preview" : ""}</span></summary>
                      <div className="mt-2"><TaskCard task={k} minutes={k.minutes} note="" /></div></details>
                  </li>
                ))}
                {qs.map((q) => (
                  <li key={q.id} className="rounded-md border bg-card px-3 py-2">
                    <details><summary className="cursor-pointer"><span className="mr-2 text-xs font-medium">{q.criterion}</span>{q.question}</summary>
                      <RichText text={q.answer} className="mt-2 text-sm" /></details>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </>
  );
}
