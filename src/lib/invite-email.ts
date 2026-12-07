// The invitation email: a button to the sign-in screen with the email filled in. No sign-in code –
// the code comes only when the invited person presses Send code, so it is fresh and never wasted.

/** Sign-in screen with the email filled in. Uses the current origin, so local and live each link to themselves. */
export const inviteLink = (email: string, origin = typeof window === "undefined" ? "" : window.location.origin) =>
  `${origin}/?invite=${encodeURIComponent(email.toLowerCase().trim())}`;

/** Email from an invite link (?invite=...), or "" if none or not an email. */
export const invitedEmail = (search: string) => {
  const e = (new URLSearchParams(search).get("invite") ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : "";
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function inviteEmail(p: { email: string; name: string; invitedBy: string; link: string }) {
  const name = esc(p.name), by = esc(p.invitedBy), link = esc(p.link), email = esc(p.email);
  return {
    subject: "You've been invited to Interview Cockpit",
    text: `Hi ${p.name},\n\n${p.invitedBy} has invited you to Interview Cockpit, where we run and score interviews.\n\nOpen this link, press Send code, and type the code we email you:\n${p.link}\n\nYour email (${p.email}) is already filled in.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:520px;color:#111">
<h2 style="margin:0 0 12px">You've been invited to Interview Cockpit</h2>
<p>Hi ${name},</p>
<p>${by} has invited you to Interview Cockpit, where we run and score interviews.</p>
<p style="margin:24px 0"><a href="${link}" style="background:#0f766e;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block">Accept invite</a></p>
<p>The button opens the sign-in page with your email (${email}) filled in. Press <b>Send code</b>, then type the code we email you.</p>
<p style="color:#666;font-size:13px">If the button does not work, copy this link into your browser:<br>${link}</p>
</div>`,
  };
}
