import { cn } from "@/lib/utils";

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error?: string }) {
  if (!error) return null;
  return <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>;
}

export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn("h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
      {...props}
    />
  );
}

/** Downloads text or binary data as a file in the browser. */
export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * The app's loader: a small stopwatch (it is an interview clock app) with a teal arc running round the dial.
 * Always in the middle of the screen. Motion stops for people who ask their system for reduced motion.
 */
export function Loader({ label = "Loading…" }: { label?: string }) {
  const turn = { transformBox: "view-box", transformOrigin: "24px 27px" } as const;
  return (
    // The clock face sits on the exact centre of the screen; the label hangs below it so it never pushes the clock up.
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
      <div className="relative">
        <svg viewBox="0 0 48 48" className="size-10" aria-hidden>
          <rect x="20" y="1" width="8" height="4" rx="2" fill="var(--now)" />
          <rect x="23" y="4" width="2" height="4" fill="var(--muted-foreground)" />
          <circle cx="24" cy="27" r="17" fill="var(--card)" stroke="var(--border)" strokeWidth="4" />
          <circle cx="24" cy="27" r="17" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" strokeDasharray="26 81"
            style={turn} className="animate-spin [animation-duration:1.1s] motion-reduce:animate-none" />
          <line x1="24" y1="27" x2="24" y2="16" stroke="var(--foreground)" strokeWidth="2.5" strokeLinecap="round"
            style={turn} className="animate-spin [animation-duration:3.3s] motion-reduce:animate-none" />
          <circle cx="24" cy="27" r="2.5" fill="var(--foreground)" />
        </svg>
        <p className="absolute top-full left-1/2 mt-2 -translate-x-1/2 whitespace-nowrap text-xs font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

/** While data loads: the loader; if loading failed: the error. */
export function LoadState({ error, label }: { error?: string; label?: string }) {
  return error ? <ErrorNote error={error} /> : <Loader label={label} />;
}
