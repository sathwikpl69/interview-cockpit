"use client";
import { useState } from "react";
import type { Task } from "@/lib/template";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/rich-text";
import { exampleLines } from "@/lib/candidate-md";

// One coding or build task with its examples, interviewer notes, preview and solutions grouped by approach.
export function TaskCard({ task, minutes, onDownload, note = "picked for this candidate (the next candidate gets a different one)" }: { task: Task; minutes: number; onDownload?: () => void; note?: string }) {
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
          <p className="text-sm text-muted-foreground">{task.kind === "coding" ? "Live coding – Google allowed, no AI" : "Build task – AI tools allowed"} · {minutes} min{note && ` · ${note}`}</p>
        </div>
        {onDownload && <Button size="sm" variant="outline" onClick={onDownload} title="This task as a file, with the time for this stage – send it to the candidate">Download for candidate (.md)</Button>}
      </div>
      <div className="space-y-4 p-4">
        {task.rules && <RichText text={task.rules} className="text-sm text-muted-foreground" />}
        <RichText text={task.brief} className="text-[15px]" />
        {task.examples.map((e, n) => (
          <div key={n}><h4 className="text-sm font-medium">Example {n + 1}</h4>
            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-[13px]">{exampleLines(e).join("\n")}</pre></div>
        ))}
        {task.constraints.length > 0 && <div><h4 className="text-sm font-medium">Constraints</h4><ul className="mt-1 list-disc space-y-1 pl-5 font-mono text-[13px]">{task.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
        {task.data && <div><h4 className="text-sm font-medium">Sample data (also in the file)</h4><pre className="mt-1 max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-[13px]">{task.data}</pre></div>}
        {task.preview && (
          <div>
            <h4 className="text-sm font-medium">Preview – what a finished app looks like (for you, not the candidate)</h4>
            {/* Static page from the template; sandbox="" blocks scripts, forms and navigation inside it. */}
            <iframe title={`Preview: ${task.title}`} sandbox="" srcDoc={task.preview} className="mt-1 h-[420px] w-full rounded-md border bg-white" />
          </div>
        )}
        {list("Look for", task.lookFor)}
        {list("Hints, in this order (count them) – also at the end of the candidate's file", task.hints, true)}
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
                        : <pre className="mt-1 overflow-x-auto rounded-md bg-foreground p-3 font-mono text-[13px] leading-relaxed text-background">{s.run ? `${s.code}\n\n${s.run}` : s.code}</pre>}
                      {s.output && <><div className="mt-2 text-xs font-medium text-muted-foreground">When you run it, you see</div>
                        <pre className="mt-1 overflow-x-auto rounded-md border bg-muted p-3 font-mono text-[13px]">{s.output}</pre></>}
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
