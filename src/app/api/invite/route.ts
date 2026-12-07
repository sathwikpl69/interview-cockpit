import { createClient } from "@supabase/supabase-js";

// Has Supabase email a team member their sign-in link (the "Confirm signup" template for a first sign-in,
// "Magic link" after that). Its button signs them in with one click; no code to type.
// Only admins may invite, and only people already on the team list (row level security decides both).

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  // 403/409, never 401: a 401 reads like "your login expired".
  if (!token) return Response.json({ error: "Only admins can send invites." }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const sb = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const admin = await sb.rpc("is_admin");
  if (admin.error || admin.data !== true) return Response.json({ error: "Only admins can send invites." }, { status: 403 });

  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim().toLowerCase();
  const member = await sb.from("allowed_users").select("email").eq("email", email).maybeSingle();
  if (member.error) return Response.json({ error: member.error.message }, { status: 409 });
  if (!member.data) return Response.json({ error: "Add this person to the team first." }, { status: 404 });

  // A fresh client without the admin's token: this is the same request the sign-in page makes for them.
  // The link points back at this same deployment, so local invites open local and live open live.
  const anon = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: `${new URL(req.url).origin}/` } });
  if (error) {
    const wait = error.message.match(/after (\d+) seconds/)?.[1];
    return Response.json({ error: wait ? `An email went to them a moment ago. Try again in ${wait} seconds.` : `The invite email could not be sent: ${error.message}` }, { status: 409 });
  }
  return Response.json({ ok: true });
}
