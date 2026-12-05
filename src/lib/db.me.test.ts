import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake Supabase client: each test sets what the team lookup returns.
const lookup = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createBrowserClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: lookup }) }) }) }),
}));
const { db } = await import("./db");

const member = { email: "test.member@example.com", display_name: "Test Member", is_admin: false, is_interviewer: true };

describe("db.me – who is signed in", () => {
  beforeEach(() => { lookup.mockReset(); });

  it("returns the team row for a team member", async () => {
    lookup.mockResolvedValue({ data: member, error: null });
    await expect(db.me("Test.Member@example.com")).resolves.toEqual(member);
  });

  it("returns null only when the email really is not on the team", async () => {
    lookup.mockResolvedValue({ data: null, error: null });
    await expect(db.me("someone.else@example.com")).resolves.toBeNull();
  });

  // A slow or dropped connection must not look like "not on the team".
  it("throws when the lookup fails twice, instead of saying 'not on the team'", async () => {
    lookup.mockResolvedValue({ data: null, error: { message: "Failed to fetch" } });
    await expect(db.me("test.member@example.com")).rejects.toThrow("Failed to fetch");
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("a second try rescues one dropped connection", async () => {
    lookup.mockResolvedValueOnce({ data: null, error: { message: "Failed to fetch" } }).mockResolvedValueOnce({ data: member, error: null });
    await expect(db.me("test.member@example.com")).resolves.toEqual(member);
  });
});
