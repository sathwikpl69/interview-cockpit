"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { db, invitedEmail, linkToken, supabase, type TeamMember } from "@/lib/db";
import { AppShell } from "./app-shell";
import { Loader } from "./bits";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Eye, EyeOff } from "lucide-react";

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

/** Sign-in with email + password; the first time (and after a forgotten password) by an emailed link or code. Only emails on the team list get in. */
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
  // First sign-in (by link or code) sets a password, so later sign-ins need no email. After "forgot password" too.
  if (!session.user.user_metadata?.has_password || wantsNewPassword()) return <SetPassword hasOne={!!session.user.user_metadata?.has_password} />;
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

// A password box with an eye button to show or hide what was typed.
function PasswordInput(props: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-10" />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="flex flex-1 items-center justify-center p-6"><div className="w-full max-w-sm">{children}</div></main>;
}

// Set in this tab when someone signs in by an emailed link or code, so they are asked for a (new) password.
const NEW_PW = "set-password";
const wantsNewPassword = () => { try { return sessionStorage.getItem(NEW_PW) === "1"; } catch { return false; } };
const markNewPassword = (on: boolean) => { try { if (on) sessionStorage.setItem(NEW_PW, "1"); else sessionStorage.removeItem(NEW_PW); } catch { /* ignore */ } };

function SetPassword({ hasOne }: { hasOne: boolean }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setError("Use at least 8 characters.");
    if (pw !== again) return setError("The two passwords are different.");
    setBusy(true); setError("");
    const { error } = await supabase.auth.updateUser({ password: pw, data: { has_password: true } });
    setBusy(false);
    if (error) return setError(error.message);
    markNewPassword(false);
  }
  return (
    <Centered>
      <h1 className="text-2xl font-semibold tracking-tight">{hasOne ? "Set a new password" : "Set your password"}</h1>
      <p className="text-muted-foreground mt-1 mb-8">Next time, sign in with your email and this password. You stay signed in on this device until you sign out.</p>
      <form className="space-y-3" onSubmit={save}>
        <Label htmlFor="pw">Password</Label>
        <PasswordInput id="pw" autoComplete="new-password" required autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
        <Label htmlFor="pw2">Type it again</Label>
        <PasswordInput id="pw2" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
        {hasOne && <Button type="button" variant="ghost" className="w-full" onClick={() => { markNewPassword(false); location.reload(); }}>Keep my current password</Button>}
      </form>
      {error && <p role="alert" className="text-destructive mt-4 text-sm">{error}</p>}
    </Centered>
  );
}

function SignIn() {
  // Email buttons link here with ?invite=<email>&token_hash=...; one click on Continue signs in.
  // A link is opened only on a click, never on load: company mail scanners open links and would use it up.
  // SignIn only renders after the browser has checked the session, so window is always there.
  const [search] = useState(() => (typeof window === "undefined" ? "" : window.location.search));
  const [token, setToken] = useState(() => linkToken(search));
  const [email, setEmail] = useState(() => invitedEmail(search));
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  // password = normal sign-in; link = ask for an email; sent = email sent, code box shown.
  const [step, setStep] = useState<"password" | "link" | "sent">(() => (invitedEmail(search) ? "link" : "password"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(fn: () => Promise<{ error: { message: string } | null }>, after?: () => void) {
    setBusy(true); setError("");
    const { error } = await fn();
    setBusy(false);
    // Supabase allows one email per address per minute; say it in plain words.
    const wait = error?.message.match(/after (\d+) seconds/)?.[1];
    if (error) setError(wait ? `An email was sent a moment ago. Check your inbox, or wait ${wait} seconds to ask for a new one.` : error.message === "Invalid login credentials" ? "Wrong email or password. First time here, or forgot it? Use the email link below." : error.message);
    else after?.();
  }
  const signedInByEmail = () => { markNewPassword(true); history.replaceState(null, "", "/"); };
  const sendLink = () => run(() => supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/` } }), () => setStep("sent"));

  if (token)
    return (
      <Centered>
        <h1 className="text-2xl font-semibold tracking-tight">Interview Cockpit</h1>
        <p className="text-muted-foreground mt-1 mb-8">{email ? <>Sign in as <b>{email}</b>.</> : "Finish signing in."} Then you set a password for next time.</p>
        <Button className="w-full" disabled={busy} onClick={() => run(() => supabase.auth.verifyOtp({ token_hash: token.tokenHash, type: token.type }), signedInByEmail)}>
          {busy ? "Signing in…" : "Continue"}
        </Button>
        {error && (
          <>
            <p role="alert" className="text-destructive mt-4 text-sm">This link has expired or was already used. Ask for a new one.</p>
            <Button variant="outline" className="mt-3 w-full" onClick={() => { setToken(null); setError(""); setStep("link"); history.replaceState(null, "", "/"); }}>Email me a new link</Button>
          </>
        )}
      </Centered>
    );

  return (
    <Centered>
      <h1 className="text-2xl font-semibold tracking-tight">Interview Cockpit</h1>
      <p className="text-muted-foreground mt-1 mb-8">
        {step === "password" ? "Sign in with your work email and password." : step === "link" ? "First time, or forgot your password? We email you a sign-in link." : `We emailed ${email}. Press the button in the email, or type the code from it here.`}
      </p>
      {step === "password" && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => supabase.auth.signInWithPassword({ email: email.trim(), password })); }}>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <button type="button" className="text-sm text-primary hover:underline" onClick={() => { setError(""); setStep("link"); }}>Forgot password?</button>
          </div>
          <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => { setError(""); setStep("link"); }}>First time here? Get a sign-in link</Button>
        </form>
      )}
      {step === "link" && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); sendLink(); }}>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in link"}</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => { setError(""); setStep("password"); }}>I have a password</Button>
        </form>
      )}
      {step === "sent" && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" }), signedInByEmail); }}>
          <Label htmlFor="code">Code from the email</Label>
          <Input id="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Checking…" : "Sign in"}</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => { setStep("link"); setCode(""); setError(""); }}>Use a different email</Button>
        </form>
      )}
      {error && <p role="alert" className="text-destructive mt-4 text-sm">{error}</p>}
    </Centered>
  );
}
