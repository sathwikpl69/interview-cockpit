"use client";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMe, useMode } from "./auth-gate";
import { Button } from "./ui/button";

export const profileHref = (email: string) => `/people/${encodeURIComponent(email)}`;

/**
 * An interviewer's name. Hover shows their email (two people can share a name).
 * Admins, and the person themself, can click through to the profile. Use link={false} inside another link.
 */
export function Person({ name, email, link = true }: { name: string; email: string; link?: boolean }) {
  const me = useMe();
  const { mode } = useMode();
  const canOpen = link && (mode === "admin" || me.email === email);
  const cls = "underline decoration-dotted decoration-1 underline-offset-4";
  return canOpen
    ? <Link href={profileHref(email)} title={`${email} – open profile`} className={`${cls} hover:text-primary`}>{name}</Link>
    : <span title={email} className={`${cls} cursor-help`}>{name}</span>;
}

// Counts page changes inside the app, so Back knows whether the previous page is ours.
let inAppPages = 0;
export function useTrackPages() {
  const path = usePathname();
  useEffect(() => { inAppPages++; }, [path]);
}

/** Goes back to the page you came from; opened from a bookmark or a new tab, it goes to `fallback` instead. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => (inAppPages > 1 ? router.back() : router.push(fallback))}>
      ← Back
    </Button>
  );
}
