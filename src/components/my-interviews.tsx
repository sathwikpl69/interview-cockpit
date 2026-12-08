"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { db, type CandidateRow, type InterviewRow } from "@/lib/db";
import { useLoad } from "@/hooks/use-load";
import { useLive } from "@/hooks/use-live";
import { useMe } from "./auth-gate";
import { Button } from "./ui/button";
import { PageHeader, LoadState } from "./bits";

type Row = { c: CandidateRow; round: string; iv?: InterviewRow };

/** Interviewer home: only the candidates assigned to me or interviewed by me. */
export function MyInterviews() {
  const me = useMe();
  const router = useRouter();
  const [opening, setOpening] = useState<string | null>(null);
  const data = useLoad(async () => {
    const [cands, ivs, rounds] = await Promise.all([db.myCandidates(me.email), db.allInterviews(), db.rounds()]);
    const names = new Map(rounds.map((r) => [r.id, r.name]));
    const mine = new Map(ivs.filter((i) => i.interviewer_email === me.email).map((i) => [i.candidate_id, i]));
    return cands.filter((c) => names.has(c.round_id)).map((c): Row => ({ c, round: names.get(c.round_id)!, iv: mine.get(c.id) }))
      .sort((a, b) => a.round.localeCompare(b.round) || (a.c.number ?? 1e9) - (b.c.number ?? 1e9));
  }, [me.email]);
  useLive(data.reload, ["candidates", "interviews"]);

  async function open(c: CandidateRow) {
    setOpening(c.id);
    try { const iv = await db.openInterview(c.id, me); router.push(`/interviews/${iv.id}`); }
    catch (e) { toast.error((e as Error).message); setOpening(null); }
  }

  if (!data.data) return <LoadState error={data.error} label="Loading your interviews…" />;
  const groups: [string, Row[]][] = [
    ["In progress", data.data.filter((r) => r.iv?.status === "in_progress")],
    ["To do", data.data.filter((r) => !r.iv || r.iv.status === "not_started")],
    ["Done", data.data.filter((r) => r.iv?.status === "done")],
  ];

  return (
    <div className="max-w-4xl">
      <PageHeader title="My interviews" sub="Candidates assigned to you. An admin assigns them on the round page." />
      <HowItWorks />
      {data.data.length === 0 && (
        <p className="rounded-lg border border-dashed bg-card px-4 py-8 text-center text-muted-foreground">
          Nothing assigned to you yet. You can also open a round and start any candidate from there. <Link className="underline" href="/rounds">Go to rounds</Link>
        </p>
      )}
      {groups.map(([title, rows]) => rows.length > 0 && (
        <section key={title} className="mb-6" aria-labelledby={`g-${title}`}>
          <h2 id={`g-${title}`} className="mb-2 font-semibold">{title} <span className="font-normal text-muted-foreground">({rows.length})</span></h2>
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map(({ c, round, iv }) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="w-8 tabular-nums text-muted-foreground">{c.number ? `#${c.number}` : ""}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{c.name}{c.fields.slot && <span className="ml-2 font-normal tabular-nums text-muted-foreground">{c.fields.slot}</span>}</div>
                  <div className="text-sm text-muted-foreground">{[c.fields.usn, c.fields.branch, c.fields.company].filter(Boolean).join(" · ")}{" · "}{round}</div>
                </div>
                {iv?.status === "done" && <><span className="w-16 text-right font-mono text-sm tabular-nums">{iv.total ?? "–"}/100</span><span className={cn("w-28 text-sm", iv.proceed ? "text-pass" : "text-muted-foreground")}>{iv.proceed ? "Proceed" : "Not proceeding"}</span></>}
                <Button size="sm" className="w-32" variant={iv?.status === "done" ? "outline" : "default"} disabled={opening === c.id} onClick={() => open(c)}>
                  {opening === c.id ? "Opening…" : iv?.status === "done" ? "View my scores" : iv?.status === "in_progress" ? "Continue" : "Start interview"}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Three-step guide for a first-time interviewer. Hidden for good once dismissed (per browser). */
function HowItWorks() {
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && localStorage.getItem("howItWorksHidden") === "1");
  if (hidden) return null;
  const steps = [
    ["Open the candidate", "Press Start interview next to their name. Their details and GitHub link are at the top."],
    ["Follow the screen", "Press Start on the clock. Each stage tells you what to ask; open a model answer only if you need it. Tap 1–5 for each score as you go."],
    ["Finish", "When every score is in, press Finish interview. It saves by itself all along, so nothing is lost if the tab closes."],
  ];
  return (
    <section aria-labelledby="how-h" className="mb-6 rounded-lg border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="how-h" className="font-semibold">How an interview works</h2>
        <Button size="sm" variant="ghost" onClick={() => { localStorage.setItem("howItWorksHidden", "1"); setHidden(true); }}>Got it, hide this</Button>
      </div>
      <ol className="mt-3 grid gap-3 sm:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
            <span><span className="block font-medium">{title}</span><span className="text-sm text-muted-foreground">{text}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}
