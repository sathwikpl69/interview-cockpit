"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/db";
import { cn } from "@/lib/utils";
import { useMe, useMode } from "./auth-gate";
import { profileHref, useTrackPages } from "./person";
import { ThemeToggle } from "./theme";

type Nav = { href: string; label: string; match: (p: string) => boolean };
// An open interview belongs under "My interviews" for an interviewer and under "Rounds" for an admin.
const home = (label: string, interviews: boolean): Nav => ({ href: "/", label, match: (p) => p === "/" || (interviews && p.startsWith("/interviews")) });
const rounds = (interviews: boolean): Nav => ({ href: "/rounds", label: "Rounds", match: (p) => p.startsWith("/rounds") || (interviews && p.startsWith("/interviews")) });
const templates: Nav = { href: "/templates", label: "Templates", match: (p) => p.startsWith("/templates") };
const NAV = {
  interviewer: [home("My interviews", true), rounds(false), templates],
  admin: [home("Overview", false), rounds(true), templates,
    { href: "/team", label: "Team", match: (p: string) => p.startsWith("/team") || p.startsWith("/people") },
    { href: "/audit", label: "Audit log", match: (p: string) => p.startsWith("/audit") }],
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const me = useMe();
  const { mode, setMode } = useMode();
  const router = useRouter();
  // Switching to Interviewer on an admin-only page (Audit, Team, someone else's profile) would leave that page showing.
  const switchTo = (m: keyof typeof NAV) => {
    setMode(m);
    if (!NAV[m].some((n) => n.match(path)) && !path.startsWith("/interviews") && decodeURIComponent(path) !== `/people/${me.email}`) router.push("/");
  };
  useTrackPages();
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-14 max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2">
          <Link href="/" className="font-semibold tracking-tight">Interview Cockpit</Link>
          <nav aria-label="Main" className="order-last -mx-2 flex w-full gap-1 overflow-x-auto sm:order-none sm:mx-0 sm:w-auto">
            {NAV[mode].map((n) => (
              <Link key={n.href} href={n.href} aria-current={n.match(path) ? "page" : undefined}
                className={cn("rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                  n.match(path) && "bg-accent text-accent-foreground font-medium")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            {me.is_admin && me.is_interviewer && (
              <div role="group" aria-label="View" className="flex rounded-md border p-0.5">
                {(["interviewer", "admin"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} onClick={() => switchTo(m)}
                    className={cn("rounded px-2.5 py-1 text-sm", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {m === "interviewer" ? "Interviewer" : "Admin"}
                  </button>
                ))}
              </div>
            )}
            <ThemeToggle />
            <Link href={profileHref(me.email)} title={`${me.email} – my profile`} className="text-muted-foreground hover:text-foreground hover:underline underline-offset-4">{me.display_name}</Link>
            <button type="button" className="whitespace-nowrap text-muted-foreground underline-offset-4 hover:underline" onClick={() => supabase.auth.signOut()}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-5 py-6">{children}</main>
    </div>
  );
}
