"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { db } from "@/lib/db";
import { buildOverview } from "@/lib/overview";
import { useLoad } from "@/hooks/use-load";
import { Person } from "./person";
import { useLive } from "@/hooks/use-live";
import { ErrorNote, PageHeader, LoadState } from "./bits";

/** Admin home. Updates live (Realtime push, at most 5 s behind) without reloading the page. */
export function Overview() {
  const data = useLoad(async () => {
    const [rounds, cands, ivs] = await Promise.all([db.rounds(), db.allCandidates(), db.allInterviews()]);
    return { rounds, cands, ivs };
  });
  useLive(data.reload, ["rounds", "candidates", "interviews"]);
  // Re-render every 30 s so "minutes in" keeps counting between changes.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const h = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(h); }, []);

  if (!data.data) return <LoadState error={data.error} label="Loading the overview…" />;
  const o = buildOverview(data.data.rounds, data.data.cands, data.data.ivs, now);

  return (
    <div className="space-y-8">
      <PageHeader title="Overview" sub="Everything happening across all rounds. Updates live." />
      <ErrorNote error={data.error} />

      <section aria-labelledby="live-h">
        <h2 id="live-h" className="mb-2 flex items-center gap-2 font-semibold">
          <span className="relative flex size-2.5" aria-hidden><span className="absolute inline-flex size-full animate-ping rounded-full bg-over opacity-60" /><span className="relative inline-flex size-2.5 rounded-full bg-over" /></span>
          Live now <span className="font-normal text-muted-foreground">({o.live.length})</span>
        </h2>
        {o.live.length === 0 ? <Empty>No interview is running right now.</Empty> : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {o.live.map((l) => (
              <li key={l.id}>
                <Link href={`/interviews/${l.id}`} className="block rounded-lg border bg-card p-4 hover:border-primary">
                  <div className="flex items-baseline justify-between gap-2"><span className="font-medium">{l.candidate}</span><span className="font-mono text-sm tabular-nums">{l.minutesIn} min</span></div>
                  <div className="text-sm text-muted-foreground"><Person name={l.interviewer} email={l.interviewerEmail} link={false} /> · {l.round}</div>
                  <div className="mt-2 flex items-center justify-between text-sm"><span className="rounded bg-now-soft px-1.5 py-0.5 font-medium text-now-text">{l.stage}</span><span className="text-muted-foreground">{l.rated}/{l.criteria} rated</span></div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {o.unfinished.length > 0 && (
          <div className="mt-3 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Started but not finished</span> (no change for 3+ hours):{" "}
            {o.unfinished.map((u, n) => (
              <span key={u.id}>{n > 0 && " · "}<Link className="underline hover:text-foreground" href={`/interviews/${u.id}`}>{u.candidate}</Link> ({u.interviewer}, {u.round})</span>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
        <section aria-labelledby="rounds-h">
          <h2 id="rounds-h" className="mb-2 font-semibold">Rounds</h2>
          {o.rounds.length === 0 ? <Empty>No rounds yet. <Link className="underline" href="/rounds">Start one</Link>.</Empty> : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Round</th><th className="px-3 py-2 text-right font-medium">Candidates</th><th className="px-3 py-2 text-right font-medium">Scored</th><th className="px-3 py-2 text-right font-medium">Proceed</th><th className="px-3 py-2 text-right font-medium">Discuss</th></tr></thead>
                <tbody>{o.rounds.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="px-3 py-2"><Link className="font-medium hover:underline" href={`/rounds/${r.id}`}>{r.name}</Link></td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.candidates}</td><td className="px-3 py-2 text-right tabular-nums">{r.done}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-pass">{r.proceed}</td><td className="px-3 py-2 text-right tabular-nums">{r.discuss || "–"}</td>
                  </tr>))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="discuss-h">
          <h2 id="discuss-h" className="mb-2 font-semibold">Needs discussion</h2>
          {o.discuss.length === 0 ? <Empty>No disagreements. Interviewers are within 1 point on every criterion.</Empty> : (
            <ul className="divide-y rounded-lg border bg-card">
              {o.discuss.map((d) => (
                <li key={d.candidateId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span><Link className="font-medium hover:underline" href={`/rounds/${d.roundId}`}>{d.candidate}</Link> <span className="text-muted-foreground">· {d.round}</span></span>
                  <span className="text-muted-foreground">Differ on {d.criteria.join(", ")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="latest-h">
        <h2 id="latest-h" className="mb-2 font-semibold">Latest results</h2>
        {o.latest.length === 0 ? <Empty>No finished interviews yet.</Empty> : (
          <ul className="divide-y rounded-lg border bg-card">
            {o.latest.map((l) => (
              <li key={l.id}>
                <Link href={`/interviews/${l.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/50">
                  <span className="w-60 shrink-0 truncate font-medium" title={l.candidate}>{l.candidate}</span>
                  <span className="text-muted-foreground"><Person name={l.interviewer} email={l.interviewerEmail} link={false} /> · {l.round}</span>
                  <span className="ml-auto w-16 text-right font-mono tabular-nums">{l.total ?? "–"}/100</span>
                  <span className={cn("w-28", l.proceed ? "font-medium text-pass" : "text-muted-foreground")}>{l.proceed ? "Proceed" : "Not proceeding"}</span>
                  <span className="w-28 text-right text-muted-foreground">{new Date(l.finishedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}
