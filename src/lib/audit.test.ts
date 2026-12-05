import { describe, expect, it } from "vitest";
import { describeAudit } from "./audit";
import type { AuditRow } from "./db";

const row = (p: Partial<AuditRow>): AuditRow => ({ id: 1, at: "2026-12-05T10:00:00Z", actor: "a@example.test", action: "update", table_name: "interviews", row_id: "i1", round_id: null, details: {}, ...p });
const names = { candidateOfInterview: new Map([["i1", "Asha"]]), candidate: new Map([["c1", "Ravi"]]), round: new Map([["r1", "Round 1"]]) };

describe("describeAudit", () => {
  it("shows each rating change from old to new", () => {
    const s = describeAudit(row({ details: { ratings: { from: { A1: 3 }, to: { A1: 4, B1: 2 } } } }), names);
    expect(s).toContain("Asha");
    expect(s).toContain("A1 3 → 4");
    expect(s).toContain("B1 – → 2");
  });
  it("says when an interview was finished, with the total", () => {
    expect(describeAudit(row({ details: { status: { from: "in_progress", to: "done" }, total: { from: null, to: 76 } } }), names)).toMatch(/finished.*Asha.*76/i);
  });
  it("names a reopened interview", () => {
    expect(describeAudit(row({ details: { status: { from: "done", to: "in_progress" } } }), names)).toMatch(/reopened/i);
  });
  it("describes adding and deleting candidates by name", () => {
    expect(describeAudit(row({ action: "insert", table_name: "candidates", row_id: "c9", details: { name: "Kiran" } }), names)).toBe("Added candidate Kiran");
    expect(describeAudit(row({ action: "delete", table_name: "candidates", row_id: "c9", details: { name: "Kiran" } }), names)).toBe("Deleted candidate Kiran");
  });
  it("describes team role changes", () => {
    expect(describeAudit(row({ table_name: "allowed_users", row_id: "d@example.test", details: { is_admin: { from: false, to: true } } }), names))
      .toBe("Changed d@example.test: admin no → yes");
  });
  it("describes an assignment change by email", () => {
    expect(describeAudit(row({ table_name: "candidates", row_id: "c1", details: { assigned_to: { from: null, to: "b@example.test" } } }), names))
      .toBe("Changed candidate Ravi: interviewer – → b@example.test");
  });
});
