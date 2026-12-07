import type { Task, Template } from "./template";

/**
 * The candidate's task(s) as one Markdown file. The cockpit sends one stage at a time; several tasks get a contents table.
 * Times are the STAGE times (a stage has one task per candidate). The problem reads exactly as in the cockpit
 * (examples, constraints, and for a coding problem its hints last); never includes solutions or what to look for.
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
    task.examples.forEach((e, n) => lines.push(`### Example ${n + 1}`, "", "```", ...exampleLines(e), "```", ""));
    if (task.constraints.length) lines.push("### Constraints", "", ...task.constraints.map((c) => `- ${c}`), "");
    if (task.data) lines.push("### Sample data", "", "```", task.data, "```", "");
    // Coding problems carry their hints at the end, as on LeetCode; a build task's hints stay with the interviewer.
    if (task.kind === "coding" && task.hints.length) lines.push("### Hints (only if you are stuck – try without them first)", "", ...task.hints.map((h, k) => `${k + 1}. ${h}`), "");
  });
  return lines.join("\n");
}

export const packFileName = (candidateName: string, title = "interview-tasks") =>
  slug(title) + "-" + (slug(candidateName) || "candidate") + ".md";
const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** One example the LeetCode way. Shared with the cockpit so the file and the screen read the same. */
export const exampleLines = (e: Task["examples"][number]) => [`Input: ${e.input}`, `Output: ${e.output}`, ...(e.explanation ? [`Explanation: ${e.explanation}`] : [])];
