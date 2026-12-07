import { validateTemplate, type Template } from "./template";
import { techIntern } from "./templates/tech-intern";

// Server-only. Only the role description is sent to Gemini – never candidate names, USNs or scores
// (free-tier prompts may be used by Google to improve its models).

export type GenerateInput = { role: string; details: string; candidateKind: "student" | "experienced"; minutes: number };

const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

function prompt(input: GenerateInput, previousErrors?: string[]) {
  return `You design structured technical interviews. Create ONE interview template as JSON for this role.

Role: ${input.role}
Details from the interviewer: ${input.details || "(none)"}
Candidate type: ${input.candidateKind}
Total interview length: ${input.minutes} minutes (stage minutes must add up to exactly this).

Rules:
- Return ONLY JSON with exactly the same shape and field names as the EXAMPLE below.
- 4 to 6 stages. Include one live coding stage (Google allowed, no AI) with a POOL of 6–8 coding tasks of kind "coding" (each candidate gets one), each with examples, specific hints, and correct solutions in JavaScript and Python for at least two approaches: "1. Brute force – O(…)" and "2. Better – O(…)", each with a one-line "explain".
- Include one build stage with a pool of 2–3 tasks of kind "build" where AI tools are allowed, each with "data" (sample JSON rows the candidate loads), lookFor, followUps and a solution plan. Write briefs in short sections: "What to build", "Must have" (numbered), "Nice to have".
- Question stages with a larger pool set "questionsPerCandidate" so neighbouring candidates get different questions.
- Every model answer uses the same layout as the example: "Listen for", "A good answer can also sound like", "Weak answer", "If they get stuck, ask".
- 8 to 10 criteria; weights must add up to exactly 100; each has poor/good/excellent descriptions.
- Every stage lists the criteria ids it scores. Every question has a model answer a strong candidate would give.
- At least 3 questions per non-coding stage. Use ids that are unique. Reference only ids that exist.
- passRule: keep the same structure as the example; choose sensible minimums for this role.
- Write in plain, simple English. No company names unless given in the details.
${previousErrors ? `\nYour previous answer failed validation with these errors. Fix all of them:\n- ${previousErrors.join("\n- ")}\n` : ""}
EXAMPLE (a different role, for shape only):
${JSON.stringify(techIntern)}`;
}

async function callGemini(text: string): Promise<unknown> {
  const send = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } }),
  });
  let res = await send();
  // 503 = Google's model is briefly overloaded; one retry after a short wait usually gets through.
  if (res.status === 503) { await new Promise((r) => setTimeout(r, 4000)); res = await send(); }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(res.status === 429 ? "Gemini's free limit is used up for now. Try again later, or build the template by hand."
      : res.status === 503 ? "Google's AI is busy right now (too many requests worldwide). Try again in a few minutes, or build the template by hand."
      : `Gemini error ${res.status}: ${body.slice(0, 300)}`);
  }
  const json = await res.json();
  const out = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  try { return JSON.parse(out); } catch { throw new Error("Gemini did not return valid JSON."); }
}


/** Asks Gemini for a template; retries once with the validation errors. Throws with a readable message. */
export async function generateTemplate(input: GenerateInput): Promise<{ template: Template } | { error: string; details: string[] }> {
  let errors: string[] | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await callGemini(prompt(input, errors));
    const v = validateTemplate({ ...(raw as object), candidateKind: input.candidateKind });
    if (v.ok) return { template: v.template };
    errors = v.errors.slice(0, 20);
  }
  return { error: "The AI result did not pass the checks twice.", details: errors ?? [] };
}
