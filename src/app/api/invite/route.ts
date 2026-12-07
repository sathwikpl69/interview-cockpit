import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { inviteEmail, inviteLink } from "@/lib/invite-email";

// Sends the invitation email from the server, so the SMTP password never reaches the browser.
// Only admins may invite, and only people already on the team list (row level security decides both).

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  // 403/409, never 401: a 401 reads like "your login expired".
  if (!token) return Response.json({ error: "Only admins can send invites." }, { status: 403 });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const admin = await sb.rpc("is_admin");
  if (admin.error || admin.data !== true) return Response.json({ error: "Only admins can send invites." }, { status: 403 });

  const { SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER || !SMTP_PASS) return Response.json({ error: "Invite email is not set up (SMTP_USER / SMTP_PASS missing on the server)." }, { status: 409 });

  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim().toLowerCase();
  const member = await sb.from("allowed_users").select("email, display_name").eq("email", email).maybeSingle();
  if (member.error) return Response.json({ error: member.error.message }, { status: 409 });
  if (!member.data) return Response.json({ error: "Add this person to the team first." }, { status: 404 });
  const me = await sb.auth.getUser(token);
  const myRow = me.data.user?.email ? await sb.from("allowed_users").select("display_name").eq("email", me.data.user.email).maybeSingle() : null;

  // The link points back at this same deployment, so local invites open local and live open live.
  const mail = inviteEmail({ email, name: member.data.display_name, invitedBy: myRow?.data?.display_name ?? "An admin", link: inviteLink(email, new URL(req.url).origin) });
  try {
    const port = Number(process.env.SMTP_PORT) || 587;
    await nodemailer.createTransport({ host: process.env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
      .sendMail({ from: `"Interview Cockpit" <${SMTP_USER}>`, to: email, ...mail });
  } catch (e) {
    return Response.json({ error: `The invite email could not be sent: ${(e as Error).message}` }, { status: 409 });
  }
  return Response.json({ ok: true });
}
