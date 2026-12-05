import { createClient } from "@supabase/supabase-js";
import { generateTemplate } from "@/lib/generate";

// The Gemini key stays on the server; the browser never sees it.

async function allowed(req: Request): Promise<boolean> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return false;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc("is_allowed");
  return !error && data === true;
}

export async function POST(req: Request) {
  // 403/409, never 401: a 401 reads like "your login expired".
  if (!(await allowed(req))) return Response.json({ error: "Not on the interview team." }, { status: 403 });
  if (!process.env.GEMINI_API_KEY) return Response.json({ error: "AI is not set up (GEMINI_API_KEY missing). Build the template by hand." }, { status: 409 });

  const body = await req.json().catch(() => null);
  const role = String(body?.role ?? "").trim().slice(0, 300);
  const details = String(body?.details ?? "").trim().slice(0, 2000);
  const candidateKind = body?.candidateKind === "experienced" ? "experienced" : "student";
  const minutes = Math.min(180, Math.max(15, Number(body?.minutes) || 60));
  if (!role) return Response.json({ error: "Type the role first." }, { status: 400 });

  try {
    const r = await generateTemplate({ role, details, candidateKind, minutes });
    return "template" in r ? Response.json(r) : Response.json(r, { status: 409 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
