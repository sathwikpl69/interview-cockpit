"use client";
import { toast } from "sonner";
import { db, type TeamMember } from "@/lib/db";
import { useLoad } from "@/hooks/use-load";
import { useMe } from "@/components/auth-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorNote, PageHeader } from "@/components/bits";
import { Person } from "@/components/person";

export default function TeamPage() {
  const me = useMe();
  const team = useLoad(() => db.team());
  if (!me.is_admin) return <ErrorNote error="Only admins can manage the team." />;

  async function setRole(m: TeamMember, patch: Partial<Pick<TeamMember, "is_admin" | "is_interviewer">>) {
    const next = { ...m, ...patch };
    if (!next.is_admin && !next.is_interviewer) { toast.error("Keep at least one role. To take away access, use Remove."); return; }
    try { await db.updateMember(m.email, patch); team.reload(); toast.success(`${m.display_name} updated.`); } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Team" sub="Only these people can sign in. Interviewers run interviews; admins see everything and manage rounds, templates and the team." />
      <ErrorNote error={team.error} />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Person</th><th className="px-3 py-2 text-center font-medium">Interviewer</th><th className="px-3 py-2 text-center font-medium">Admin</th><th className="px-3 py-2" /></tr></thead>
          <tbody>
            {team.data?.map((m) => {
              const self = m.email === me.email;
              return (
                <tr key={m.email} className="border-b last:border-0">
                  <td className="px-4 py-2.5"><div className="font-medium"><Person name={m.display_name} email={m.email} />{self && <span className="ml-2 text-xs font-normal text-muted-foreground">you</span>}</div><div className="text-muted-foreground">{m.email}</div></td>
                  {(["is_interviewer", "is_admin"] as const).map((k) => (
                    <td key={k} className="px-3 py-2.5 text-center">
                      {/* Your own roles are shown as text: a greyed-out tick box was hard to read and looked broken. */}
                      {self ? <span className={m[k] ? "font-medium" : "text-muted-foreground"} title="You cannot change your own roles">{m[k] ? "Yes" : "No"}</span> : (
                        <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={m[k]}
                          aria-label={`${k === "is_admin" ? "Admin" : "Interviewer"}: ${m.display_name}`} onChange={(e) => setRole(m, { [k]: e.target.checked })} />
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-right">
                    {!self && (
                      <Button size="sm" variant="ghost" onClick={async () => {
                        try { await db.invite(m.email); toast.success(`Invite sent to ${m.email}.`); } catch (e) { toast.error((e as Error).message); }
                      }}>Send invite</Button>
                    )}
                    {!self && (
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => {
                        if (!confirm(`Remove ${m.display_name}? They will not be able to sign in. Their past scores stay.`)) return;
                        try { await db.removeMember(m.email); team.reload(); toast.success(`${m.display_name} removed.`); } catch (e) { toast.error((e as Error).message); }
                      }}>Remove</Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">You cannot change your own roles or remove yourself, so the team always keeps an admin.</p>

      <h2 className="mt-8 mb-2 font-semibold">Add a person</h2>
      <form className="grid grid-cols-[1fr_1fr] items-end gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[1fr_1fr_auto_auto_auto]" onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget, fd = new FormData(form);
        const m = { email: String(fd.get("email")).trim().toLowerCase(), display_name: String(fd.get("name")).trim(), is_interviewer: fd.get("interviewer") === "on", is_admin: fd.get("admin") === "on" };
        if (!m.display_name) { toast.error("Type a name."); return; }
        if (!m.is_admin && !m.is_interviewer) { toast.error("Tick Interviewer, Admin or both."); return; }
        if (team.data?.some((t) => t.email === m.email)) { toast.error("This email is already on the team."); return; }
        try { await db.addMember(m); form.reset(); team.reload(); }
        catch (err) { toast.error((err as Error).message); return; }
        // Added either way; the invite email is a convenience, so a failed send says so and offers Send invite again.
        try { await db.invite(m.email); toast.success(`${m.display_name} added and invited. The email has a sign-in code and a link that opens Interview Cockpit with their email filled in.`); }
        catch (err) { toast.error(`${m.display_name} was added, but the invite email failed: ${(err as Error).message}. Use Send invite to try again.`); }
      }}>
        <div className="space-y-1.5"><Label htmlFor="t-name">Name</Label><Input id="t-name" name="name" required placeholder="e.g. Asha Rao" /></div>
        <div className="space-y-1.5"><Label htmlFor="t-email">Email</Label><Input id="t-email" name="email" type="email" required /></div>
        <label className="flex h-9 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="interviewer" defaultChecked className="size-4 accent-[var(--primary)]" />Interviewer</label>
        <label className="flex h-9 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="admin" className="size-4 accent-[var(--primary)]" />Admin</label>
        <Button type="submit">Add</Button>
      </form>
    </div>
  );
}
