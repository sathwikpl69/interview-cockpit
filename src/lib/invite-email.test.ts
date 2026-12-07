import { describe, expect, it } from "vitest";
import { inviteEmail, inviteLink } from "./invite-email";

// Synthetic data only.
const link = inviteLink("test.person@example.test", "https://app.test");
const mail = inviteEmail({ email: "test.person@example.test", name: "Test <b>Person</b>", invitedBy: "Admin A", link });

describe("inviteEmail", () => {
  it("is an invitation with an Accept invite button to sign-in with the email filled in", () => {
    expect(mail.subject).toMatch(/invited/i);
    expect(mail.html).toContain(`href="${link}"`);
    expect(mail.html).toContain("Accept invite");
    expect(mail.text).toContain(link);
    expect(link).toBe("https://app.test/?invite=test.person%40example.test");
  });

  it("carries no sign-in code (a fresh one comes from Send code)", () => {
    expect(mail.html).not.toMatch(/\b\d{6,8}\b/);
    expect(mail.text).not.toMatch(/\b\d{6,8}\b/);
  });

  it("escapes names so they cannot inject HTML", () => {
    expect(mail.html).not.toContain("<b>Person</b>");
    expect(mail.html).toContain("Test &lt;b&gt;Person&lt;/b&gt;");
  });
});
