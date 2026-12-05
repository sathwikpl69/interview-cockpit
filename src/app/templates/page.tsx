"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { db, supabase, type TemplateRow } from "@/lib/db";
import { totalMinutes } from "@/lib/template";
import { useLoad } from "@/hooks/use-load";
import { useMe, useMode } from "@/components/auth-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorNote, NativeSelect, PageHeader } from "@/components/bits";

export default function TemplatesPage() {
  const router = useRouter();
  const me = useMe();
  const list = useLoad(() => db.templates(me.is_admin));
  const admin = useMode().mode === "admin"; // edit controls follow the Interviewer / Admin switch
  const [busy, setBusy] = useState(false);
  const [aiError, setAiError] = useState<{ error: string; details?: string[] } | null>(null);

  async function duplicate(t: TemplateRow) {
    const copy = await db.saveTemplate({ content: { ...t.content, name: `${t.content.name} (copy)` }, source: "manual", checked: false });
    router.push(`/templates/${copy.id}`);
  }

  async function generate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setAiError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify(Object.fromEntries(fd)),
      });
      const json = await res.json();
      if (!res.ok) { setAiError(json); return; }
      const row = await db.saveTemplate({ content: json.template, source: "ai", checked: false });
      toast.success("Template created. Check every answer before marking it as checked.");
      router.push(`/templates/${row.id}`);
    } catch (err) { setAiError({ error: (err as Error).message }); } finally { setBusy(false); }
  }

  return (
    <div className={admin ? "grid gap-8 lg:grid-cols-[1fr_380px]" : "max-w-4xl"}>
      <section>
        <PageHeader title="Interview templates" sub="A template holds the stages, questions with model answers, tasks with solutions and the scoring rubric for one role." />
        <ErrorNote error={list.error} />
        <ul className="space-y-2">
          {list.data?.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link href={`/templates/${t.id}`} className="font-medium hover:underline">{t.name}</Link>
                <div className="text-sm text-muted-foreground">
                  {t.content.stages.length} stages · {totalMinutes(t.content)} min · {t.content.questions.length} questions · {t.content.tasks.length} tasks
                </div>
              </div>
              <Badge variant="outline">{t.source === "builtin" ? "Ready-made" : t.source === "ai" ? "Made with AI" : "Hand-made"}</Badge>
              {t.checked ? <Badge className="bg-pass text-pass-foreground">Checked</Badge> : <Badge className="bg-now text-now-foreground">Needs checking</Badge>}
              {admin && <Button size="sm" variant="outline" onClick={() => duplicate(t).catch((e) => toast.error(e.message))}>Duplicate</Button>}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">{admin ? "No AI? Duplicate a template and edit it by hand – everything works without AI." : "Open a template to prepare its questions and tasks. Only admins edit templates."}</p>
      </section>

      {admin && <aside className="self-start rounded-lg border bg-card p-5">
        <h2 className="font-semibold">Create a template with AI</h2>
        <p className="mt-1 text-sm text-muted-foreground">Only the role and details below are sent to Google Gemini. Takes about 30–60 seconds.</p>
        <form onSubmit={generate} className="mt-4 space-y-3">
          <div className="space-y-1.5"><Label htmlFor="g-role">Role</Label><Input id="g-role" name="role" required placeholder="e.g. Backend developer, 2–4 years, Node + SQL" /></div>
          <div className="space-y-1.5"><Label htmlFor="g-details">Details (optional)</Label>
            <Textarea id="g-details" name="details" rows={4} placeholder="Skills to test, the team's stack, what matters most, anything to avoid" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="g-kind">Candidates</Label>
              <NativeSelect id="g-kind" name="candidateKind" defaultValue="student"><option value="student">Students / freshers</option><option value="experienced">Experienced</option></NativeSelect></div>
            <div className="space-y-1.5"><Label htmlFor="g-min">Minutes</Label><Input id="g-min" name="minutes" type="number" min={15} max={180} defaultValue={60} /></div>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating… (up to a minute)" : "Create template"}</Button>
        </form>
        {aiError && (
          <div role="alert" className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <p className="font-medium text-destructive">{aiError.error}</p>
            {aiError.details && <ul className="mt-1 list-disc pl-5 text-muted-foreground">{aiError.details.slice(0, 6).map((d) => <li key={d}>{d}</li>)}</ul>}
            <p className="mt-2">You can try again, or duplicate the ready-made template and edit it by hand.</p>
          </div>
        )}
      </aside>}
    </div>
  );
}
