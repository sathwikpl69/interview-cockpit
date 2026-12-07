"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { db } from "@/lib/db";
import { totalMinutes } from "@/lib/template";
import { buildOverview } from "@/lib/overview";
import { useLoad } from "@/hooks/use-load";
import { useMe } from "@/components/auth-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, ErrorNote, NativeSelect } from "@/components/bits";

export default function RoundsPage() {
  const router = useRouter();
  const me = useMe();
  const rounds = useLoad(() => db.rounds());
  // Progress per round, same numbers as the Overview (interviewers only count what they are allowed to see).
  const stats = useLoad(async () => {
    const [cands, ivs] = await Promise.all([db.allCandidates(), db.allInterviews()]);
    return new Map(buildOverview(rounds.data ?? [], cands, ivs, new Date()).rounds.map((r) => [r.id, r]));
  }, [rounds.data]);
  const templates = useLoad(() => db.templates(me.is_admin));
  const [name, setName] = useState("");
  const [tplId, setTplId] = useState("");
  const usable = templates.data?.filter((t) => t.checked) ?? [];
  const chosen = usable.find((t) => t.id === tplId) ?? usable[0];

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen) return;
    if (!name.trim()) { toast.error("Type a round name."); return; }
    try {
      const r = await db.createRound(name.trim(), chosen);
      router.push(`/rounds/${r.id}`);
    } catch (err) { toast.error((err as Error).message); }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <section>
        <PageHeader title="Hiring rounds" sub="One round = one batch of candidates interviewed with the same template." />
        <ErrorNote error={rounds.error || templates.error} />
        {rounds.data?.length === 0 && <p className="text-muted-foreground">No rounds yet. Start one on the right.</p>}
        {!!rounds.data?.length && <ul className="divide-y rounded-lg border bg-card">
          {rounds.data?.map((r) => (
            <li key={r.id}>
              <Link href={`/rounds/${r.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/60">
                <div>
                  <div className="font-medium">{r.name}</div>
                  <div className="text-sm text-muted-foreground">{r.template_snapshot.name} · {totalMinutes(r.template_snapshot)} min</div>
                </div>
                <span className="text-right text-sm text-muted-foreground">
                  {stats.data?.get(r.id) && <span className="block text-foreground">{stats.data.get(r.id)!.candidates} candidate{stats.data.get(r.id)!.candidates === 1 ? "" : "s"} · {stats.data.get(r.id)!.done} scored · <span className="text-pass">{stats.data.get(r.id)!.proceed} proceeding</span></span>}
                  {new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </Link>
            </li>
          ))}
        </ul>}
      </section>

      <aside className="rounded-lg border bg-card p-5 self-start">
        <h2 className="font-semibold">Start a round</h2>
        <form onSubmit={create} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rname">Round name</Label>
            <Input id="rname" required placeholder="e.g. CEC Tech Interns – Dec 2026" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rtpl">Interview template</Label>
            <NativeSelect id="rtpl" value={chosen?.id ?? ""} onChange={(e) => setTplId(e.target.value)}>
              {usable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </NativeSelect>
            <p className="text-xs text-muted-foreground">Only checked templates are listed. <Link className="underline" href="/templates">Manage templates</Link></p>
          </div>
          <Button type="submit" className="w-full" disabled={!chosen}>Create round</Button>
        </form>
      </aside>
    </div>
  );
}
