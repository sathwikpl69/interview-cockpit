"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Toaster } from "sonner";

export type Theme = "light" | "dark" | "system";
const ORDER: Theme[] = ["light", "dark", "system"];
const NAMES: Record<Theme, string> = { light: "Light", dark: "Dark", system: "Same as device" };

/**
 * Runs in <head> before the page paints, so a dark-mode user never sees a white flash.
 * Kept as a string because it must run before React loads.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

/** The saved choice; anything unknown (an old or hand-edited value) counts as "Same as device". */
function saved(): Theme {
  if (typeof window === "undefined") return "system";
  const s = localStorage.getItem("theme");
  return ORDER.includes(s as Theme) ? (s as Theme) : "system";
}

function apply(t: Theme) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

/** One button that cycles Light → Dark → Same as device; the choice is kept on this computer. */
export function ThemeToggle() {
  // Only rendered after sign-in on the client, so localStorage is there on first render.
  const [theme, setTheme] = useState<Theme>(saved);

  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <button type="button" aria-label={`Theme: ${NAMES[theme]}. Switch to ${NAMES[next]}`} title={`Theme: ${NAMES[theme]} (click for ${NAMES[next]})`}
      onClick={() => { localStorage.setItem("theme", next); apply(next); setTheme(next); }}
      className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

/** Toasts follow the page's theme, not only the device's, so they match after a manual switch. */
export function ThemedToaster() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.classList.contains("dark"));
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    // Lives here (always mounted, even on sign-in) so "Same as device" follows a device switch on every screen.
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onDevice = () => { if (saved() === "system") apply("system"); };
    mq.addEventListener("change", onDevice);
    return () => { mo.disconnect(); mq.removeEventListener("change", onDevice); };
  }, []);
  return <Toaster position="bottom-right" richColors theme={dark ? "dark" : "light"} />;
}
