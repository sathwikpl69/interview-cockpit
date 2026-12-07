"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { db, invitedEmail, supabase, type TeamMember } from "@/lib/db";
import { AppShell } from "./app-shell";
import { Loader } from "./bits";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

export type Mode = "interviewer" | "admin";
const MeContext = createContext<{ me: TeamMember; mode: Mode; setMode: (m: Mode) => void } | null>(null);
const useCtx = () => {
  const c = useContext(MeContext);
  if (!c) throw new Error("useMe outside AuthGate");
  return c;
};
export const useMe = () => useCtx().me;
/** Which screen set is showing. People with both roles switch at the top; others have one fixed mode. */
export const useMode = () => { const { mode, setMode } = useCtx(); return { mode, setMode }; };

/** Sign-in with a one-time code by email. Only emails on the team list get in. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Who is signed in, looked up for one user id at a time.
  // failed = the check itself broke (network, timeout) – not the same as "not on the team".
  const [lookup, setLookup] = useState<{ userId: string; me: TeamMember | null; failed?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") forgetMe(); setSession(s); });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email;
  useEffect(() => {
    if (!userId || !email) return;
    const cached = readMe(userId);
    db.me(email).then(
      (me) => { saveMe(userId, me); setLookup({ userId, me }); },
      // With a remembered row, a failed re-check changes nothing (data still needs the database, which applies its own rules).
      (e: Error) => { if (!cached) setLookup({ userId, me: null, failed: e.message || "Unknown error" }); },
    );
  }, [userId, email, attempt]);
  // Until the background check answers, open straight away with what this computer last saw.
  const remembered = useMemo(() => (userId ? readMe(userId) : null), [userId]);
  const current = !session || !userId ? undefined : lookup?.userId === userId ? lookup : remembered ? { userId, me: remembered } : undefined;
  const me = current?.me;
  const [picked, setPicked] = useState<Mode | null>(() => (typeof window === "undefined" ? null : (localStorage.getItem("mode") as Mode | null)));
  const mode: Mode = !me ? "interviewer" : !me.is_interviewer ? "admin" : !me.is_admin ? "interviewer" : picked ?? "interviewer";
  const setMode = (m: Mode) => { localStorage.setItem("mode", m); setPicked(m); };

  if (session === undefined || (session && !current)) return <Loader label="Signing you in…" />;
  if (!session) return <SignIn />;
  if (current?.failed)
    return (
      <Centered>
        <h1 className="text-xl font-semibold">Couldn&rsquo;t check your access</h1>
        <p className="text-muted-foreground mt-2">The connection to the server was slow or dropped while checking the team list. This is a connection problem, not a change to your access – try again.</p>
        <p className="text-muted-foreground mt-1 text-xs">{current.failed}</p>
        <div className="mt-6 flex gap-2">
          <Button onClick={() => { setLookup(null); setAttempt((n) => n + 1); }}>Try again</Button>
          <Button variant="outline" onClick={() => supabase.auth.signOut()}>Sign out</Button>
        </div>
      </Centered>
    );
  if (!me || (!me.is_admin && !me.is_interviewer))
    return (
      <Centered>
        <h1 className="text-xl font-semibold">{me ? "You have no role yet" : "This email is not on the interview team"}</h1>
        <p className="text-muted-foreground mt-2">Signed in as {session.user.email}. Ask an admin to {me ? "tick Interviewer or Admin for you" : "add you"} under Team.</p>
        <Button variant="outline" className="mt-6" onClick={() => supabase.auth.signOut()}>Sign out</Button>
      </Centered>
    );
  return (
    <MeContext.Provider value={{ me, mode, setMode }}>
      <AppShell>{children}</AppShell>
    </MeContext.Provider>
  );
}

// The last team row seen for a user, so the app opens instantly on the next visit. Not a security check:
// the database's row level security still decides every read and write.
const meKey = (userId: string) => `me:${userId}`;
function readMe(userId: string): TeamMember | null {
  try { return JSON.parse(localStorage.getItem(meKey(userId)) ?? "null"); } catch { return null; }
}
function saveMe(userId: string, me: TeamMember | null) {
  try { if (me) localStorage.setItem(meKey(userId), JSON.stringify(me)); else localStorage.removeItem(meKey(userId)); } catch { /* storage blocked: just no fast start */ }
}
function forgetMe() {
  try { Object.keys(localStorage).filter((k) => k.startsWith("me:")).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="flex flex-1 items-center justify-center p-6"><div className="w-full max-w-sm">{children}</div></main>;
}

function SignIn() {
  // An invite email links here with ?invite=<email>; fill it in so they only press Send code.
  // SignIn only renders after the browser has checked the session, so window is always there.
  const [invited] = useState(() => (typeof window === "undefined" ? "" : invitedEmail(window.location.search)));
  const [email, setEmail] = useState(invited);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(fn: () => Promise<{ error: { message: string } | null }>, after?: () => void) {
    setBusy(true); setError("");
    const { error } = await fn();
    setBusy(false);
    // Supabase allows one code per email per minute; say it in plain words.
    const wait = error?.message.match(/after (\d+) seconds/)?.[1];
    if (error) setError(wait ? `A code was sent a moment ago. Check your inbox, or wait ${wait} seconds to ask for a new one.` : error.message); else after?.();
  }

  return (
    <Centered>
      <h1 className="text-2xl font-semibold tracking-tight">Interview Cockpit</h1>
      <p className="text-muted-foreground mt-1 mb-8">{invited ? "You've been invited. Press Send code and we email you a one-time code to sign in." : "Sign in with your work email. We send you a one-time code."}</p>
      {!sent ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } }), () => setSent(true)); }}>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send code"}</Button>
        </form>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" })); }}>
          <Label htmlFor="code">Code sent to {email}</Label>
          <Input id="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Checking…" : "Sign in"}</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => { setSent(false); setCode(""); }}>Use a different email</Button>
        </form>
      )}
      {error && <p role="alert" className="text-destructive mt-4 text-sm">{error}</p>}
    </Centered>
  );
}
