import { cn } from "@/lib/utils";

/**
 * Shows plain template text as readable blocks: a line ending in ":" becomes a heading, lines starting with
 * "•" or "-" a bullet list, "1." a numbered list. Blank lines separate blocks. Text stays plain in the template,
 * so the candidate's .md file and the JSON stay simple.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className={cn("space-y-3 leading-relaxed", className)}>
      {blocks.map((block, i) => {
        const lines = block.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
        const heading = lines.length > 1 && /:$/.test(lines[0]) && !/^\s*([•-]|\d+\.)\s/.test(lines[0]) ? lines.shift()! : null;
        return (
          <div key={i}>
            {heading && <div className="mb-1 font-semibold">{heading.replace(/:$/, "")}</div>}
            <Lines lines={lines} />
          </div>
        );
      })}
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  // Group consecutive lines of the same kind (bullet / numbered / text).
  const kind = (l: string) => (/^\s*[•-]\s/.test(l) ? "ul" : /^\s*\d+\.\s/.test(l) ? "ol" : "p");
  const groups: { k: string; items: string[] }[] = [];
  for (const l of lines) {
    const k = kind(l), last = groups[groups.length - 1];
    if (last && last.k === k && k !== "p") last.items.push(l); else groups.push({ k, items: [l] });
  }
  return (
    <>
      {groups.map((g, i) => g.k === "ul"
        ? <ul key={i} className="list-disc space-y-1 pl-5">{g.items.map((x, j) => <li key={j}>{x.replace(/^\s*[•-]\s/, "")}</li>)}</ul>
        : g.k === "ol"
          ? <ol key={i} className="list-decimal space-y-1 pl-5">{g.items.map((x, j) => <li key={j}>{x.replace(/^\s*\d+\.\s/, "")}</li>)}</ol>
          : <p key={i} className="whitespace-pre-wrap">{g.items[0]}</p>)}
    </>
  );
}
