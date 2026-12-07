import { describe, expect, it, vi } from "vitest";
vi.mock("@supabase/ssr", () => ({ createBrowserClient: () => ({}) }));
import { inviteLink, invitedEmail } from "./db";

describe("invite link", () => {
  it("round-trips an email, lower-cased and encoded", () => {
    const link = inviteLink(" Asha.Rao+hr@Example.com ", "https://app.test");
    expect(link).toBe("https://app.test/?invite=asha.rao%2Bhr%40example.com");
    expect(invitedEmail(new URL(link).search)).toBe("asha.rao+hr@example.com");
  });
  it("ignores a missing or malformed invite", () => {
    expect(invitedEmail("")).toBe("");
    expect(invitedEmail("?invite=not-an-email")).toBe("");
    expect(invitedEmail("?other=x@y.com")).toBe("");
  });
});
