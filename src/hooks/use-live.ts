"use client";
import { useEffect, useRef } from "react";
import { supabase } from "@/lib/db";

/**
 * Calls reload() whenever a row in one of the tables changes (Supabase Realtime pushes the change, ~1 s).
 * If the live connection drops, it falls back to reloading every 5 s, so the screen is never more than 5 s behind.
 */
export function useLive(reload: () => void, tables: string[]) {
  const ref = useRef(reload);
  useEffect(() => { ref.current = reload; });
  const key = tables.join(",");
  useEffect(() => {
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;
    const ch = supabase.channel(`live:${key}:${crypto.randomUUID()}`);
    for (const table of key.split(","))
      ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => ref.current(), 300); // several rows changing at once = one reload
      });
    ch.subscribe((status) => {
      clearInterval(poll);
      if (status !== "SUBSCRIBED") poll = setInterval(() => ref.current(), 5000);
      else ref.current(); // catch anything missed while (re)connecting
    });
    return () => { clearTimeout(debounce); clearInterval(poll); supabase.removeChannel(ch); };
  }, [key]);
}
