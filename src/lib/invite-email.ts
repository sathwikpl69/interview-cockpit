// Links from the sign-in emails. Supabase sends them (templates in README, Step 3): the button opens
// /?invite=<email>&token_hash=...&type=email, and one click on Continue signs the person in.

/** Sign-in screen with the email filled in. Uses the current origin, so local and live each link to themselves. */
export const inviteLink = (email: string, origin = typeof window === "undefined" ? "" : window.location.origin) =>
  `${origin}/?invite=${encodeURIComponent(email.toLowerCase().trim())}`;

/** Email from an invite link (?invite=...), or "" if none or not an email. */
export const invitedEmail = (search: string) => {
  const e = (new URLSearchParams(search).get("invite") ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : "";
};

/** The one-time sign-in token from an email button, or null. Only type=email: that covers first sign-in and every later one. */
export const linkToken = (search: string) => {
  const q = new URLSearchParams(search);
  const tokenHash = q.get("token_hash")?.trim();
  return tokenHash && q.get("type") === "email" ? { tokenHash, type: "email" as const } : null;
};
