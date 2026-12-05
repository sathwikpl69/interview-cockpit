"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { db } from "@/lib/db";
import { personStats, teamStats } from "@/lib/people";
import { useLoad } from "@/hooks/use-load";
import { useLive } from "@/hooks/use-live";
import { useMe, useMode } from "@/components/auth-gate";
import { BackButton } from "@/components/person";
import { ErrorNote, PageHeader, LoadState } from "@/components/bits";

// An interviewer's profile: workload, progress, and how their scoring compares with the team.
// Admins see anyone's; an interviewer sees their own, so the numbers are open to the person they describe.
export default function PersonPage() {
  const email = decodeURIComponent(useParams<{ email: string }>().email);
  const me = useMe();
  const admin = useMode().mode === "admin" && me.is_admin;
  const allowed = admin || me.email === email;
  const data = useLoad(async () => {
    if (!allowed) return null;
    const [team, ivs, cands, rounds] = await Promise.all([db.team(), db.allInterviews(), db.allCandidates(), db.rounds()]);
    return { person: team.find((m) => m.email === email), ivs, cands, rounds };
  }, [email, allowed]);
  useLive(data.reload, ["candidates", "interviews"]);

  if (!allowed) return <div><BackButton fallback="/" /><ErrorNote error="You can see your own profile. Only admins can see other interviewers' profiles." /></div>;
  if (!data.data) return <LoadState error={data.error} label="Loading the profile…" />;
  const { person, ivs, cands, rounds } = data.data;
  if (!person) return <div><BackButton fallback="/team" /><ErrorNote error="This person is not on the team (they may have been removed)." /></div>;

  const s = personStats(email, ivs, cands);
  const team = teamStats(ivs);
  const candName = new Map(cands.map((c) => [c.id, c]));
  const roundName = new Map(rounds.map((r) => [r.id, r.name]));
  const mine = ivs.filter((i) => i.interviewer_email === email).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
  const num = (x: number | null) => (x == null ? "–" : `${Math.round(x)}`);
  const roles = [person.is_interviewer && "Interviewer", person.is_admin && "Admin"].filter(Boolean).join(" · ");

  return (
    <div className="max-w-5xl">
      <BackButton fallback={admin ? "/team" : "/"} />
      <PageHeader title={person.display_name} sub={`${email} · ${roles}${me.email === email ? " · you" : ""}`} />

      <section aria-labelledby="work-h" className="mb-6">
        <h2 id="work-h" className="mb-2 font-semibold">Work</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
          <Stat label="Assigned" value={s.assigned} />
          <Stat label="To do" value={s.toDo} />
          <Stat label="In progress" value={s.inProgress} />
          <Stat label="Finished" value={s.done} />
        </div>
      </section>

      <section aria-labelledby="cal-h" className="mb-6">
        <h2 id="cal-h" className="mb-1 font-semibold">How they score</h2>
        <p className="mb-2 text-sm text-muted-foreground">{admin ? "Compared with the whole team." : "Your own numbers."}{admin && " A big difference is a reason to talk and compare notes, not proof that anyone is wrong."}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
          <Stat label="Average total given" value={num(s.avgTotal)} note={admin ? `team ${num(team.avgTotal)}` : undefined} />
          <Stat label="Sent to final round" value={pct(s.proceedRate)} note={admin ? `team ${pct(team.proceedRate)}` : undefined} />
          <Stat label="Average interview length" value={s.avgMinutes == null ? "–" : `${Math.round(s.avgMinutes)} min`} note="planned 60 min" />
          <Stat label="Difference from co-interviewer" value={s.panelGap == null ? "–" : `${Math.round(s.panelGap)} pts`} note={s.panelCount ? `over ${s.panelCount} shared candidate${s.panelCount === 1 ? "" : "s"}` : "no shared candidates yet"} />
        </div>
      </section>

      <section aria-labelledby="list-h">
        <h2 id="list-h" className="mb-2 font-semibold">Interviews <span className="font-normal text-muted-foreground">({mine.length})</span></h2>
        {mine.length === 0 ? <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">No interviews yet.</p> : (
          <ul className="divide-y rounded-lg border bg-card">
            {mine.map((i) => {
              const c = candName.get(i.candidate_id);
              return (
                <li key={i.id}>
                  <Link href={`/interviews/${i.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/50">
                    <span className="w-60 shrink-0 truncate font-medium" title={c?.name}>{c?.name ?? "Removed candidate"}</span>
                    <span className="text-muted-foreground">{c ? roundName.get(c.round_id) : ""}</span>
                    <span className="ml-auto w-16 text-right font-mono tabular-nums">{i.status === "done" ? `${i.total ?? "–"}/100` : ""}</span>
                    <span className={cn("w-28", i.status === "done" ? (i.proceed ? "text-pass" : "text-muted-foreground") : "")}>{i.status === "done" ? (i.proceed ? "Proceed" : "Not proceeding") : i.status === "in_progress" ? "In progress" : "Not started"}</span>
                    <span className="w-28 text-right text-muted-foreground">{new Date(i.updated_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}
