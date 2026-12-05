import type { Task, Template } from "./template";

/**
 * The candidate's task(s) as one Markdown file. The cockpit sends one stage at a time; several tasks get a contents table.
 * Times are the STAGE times (a stage has one task per candidate). Never includes solutions, hints or what to look for.
 */
export function candidatePack(t: Template, tasks: Task[], candidateName: string): string {
  const parts = tasks.map((task) => ({ task, stage: t.stages.find((s) => s.id === task.stage) }));
  const minutes = (p: (typeof parts)[number]) => p.stage?.minutes ?? p.task.minutes;
  const many = parts.length > 1;
  const lines = [`# ${many ? "Interview tasks" : parts[0]?.task.title ?? "Interview task"} – ${candidateName}`, ""];
  if (many) {
    lines.push("You will do these parts one after the other. Your interviewer tells you when each part starts.", "", "| Part | What | Time | AI tools |", "|---|---|---|---|");
    parts.forEach((p, i) => lines.push(`| ${i + 1} | ${p.task.title} | ${minutes(p)} minutes | ${p.task.kind === "coding" ? "Not allowed (Google is fine)" : "Allowed"} |`));
    lines.push("");
  }
  parts.forEach((p, i) => {
    const { task } = p;
    if (many) lines.push("---", "", `## Part ${i + 1} – ${task.title}`, "");
    lines.push(`**Time:** ${minutes(p)} minutes`, "");
    if (task.rules) lines.push("### Rules", "", task.rules, "");
    lines.push("### Task", "", task.brief, "");
    if (task.examples.length) {
      lines.push("### Examples", "", "```");
      for (const e of task.examples) lines.push(`${e.input}  →  ${e.output}`);
      lines.push("```", "");
    }
    if (task.data) lines.push("### Sample data", "", "```", task.data, "```", "");
  });
  return lines.join("\n");
}

export const packFileName = (candidateName: string, title = "interview-tasks") =>
  slug(title) + "-" + (slug(candidateName) || "candidate") + ".md";
const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
