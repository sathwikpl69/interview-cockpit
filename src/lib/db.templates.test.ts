import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake Supabase client: the templates table holds `rows`; update and insert are recorded.
let rows: Record<string, unknown>[] = [];
const update = vi.fn(), insert = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createBrowserClient: () => ({
    from: () => ({
      select: () => ({ order: async () => ({ data: rows, error: null }) }),
      update: (patch: unknown) => { update(patch); return { eq: () => ({ select: async () => ({ data: [patch], error: null }) }) }; },
      insert: async (row: unknown) => { insert(row); return { error: null }; },
    }),
  }),
}));
const { db } = await import("./db");
const { techIntern } = await import("./templates/tech-intern");

describe("db.templates – the ready-made template", () => {
  beforeEach(() => { rows = []; update.mockReset(); insert.mockReset(); });

  it("adds it for an admin when the database has none", async () => {
    await db.templates(true);
    expect(insert).toHaveBeenCalledOnce();
  });

  it("brings its own row up to date with the code", async () => {
    rows = [{ id: "t1", name: techIntern.name, source: "builtin", content: { ...techIntern, summary: "old" } }];
    await db.templates(true);
    expect(update).toHaveBeenCalledOnce();
  });

  // A deploy of the public code (sample questions) must not wipe the real questions kept in the database.
  it("never overwrites a different ready-made template in the database", async () => {
    rows = [{ id: "t1", name: "Real questions", source: "builtin", content: { ...techIntern, name: "Real questions" } }];
    await db.templates(true);
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
});
