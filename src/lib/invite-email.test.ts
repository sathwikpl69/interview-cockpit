import { describe, expect, it } from "vitest";
import { invitedEmail, linkToken } from "./invite-email";

// Synthetic data only.
describe("linkToken", () => {
  it("reads the token an email button carries, next to the invited email", () => {
    const search = "?invite=test.person@example.test&token_hash=abc123&type=email";
    expect(linkToken(search)).toEqual({ tokenHash: "abc123", type: "email" });
    expect(invitedEmail(search)).toBe("test.person@example.test");
  });

  it("ignores links without a token or with another type", () => {
    expect(linkToken("?invite=test.person@example.test")).toBeNull();
    expect(linkToken("?token_hash=&type=email")).toBeNull();
    expect(linkToken("?token_hash=abc123&type=recovery")).toBeNull();
  });
});
