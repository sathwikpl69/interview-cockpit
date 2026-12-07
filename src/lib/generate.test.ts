import { afterEach, describe, expect, it, vi } from "vitest";
import { generateTemplate } from "./generate";
import { techIntern } from "./templates/tech-intern";

// No network: fetch is replaced. Checks only how Gemini's busy answer (503) is handled.
const input = { role: "Test role", details: "", candidateKind: "student" as const, minutes: 60 };
const busy = () => new Response('{"error":{"code":503}}', { status: 503 });
const ok = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(techIntern) }] } }] }), { status: 200 });

describe("generateTemplate when Gemini is busy", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("retries once after a 503 and returns the template", async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", f);
    const p = generateTemplate(input);
    await vi.runAllTimersAsync();
    expect(await p).toHaveProperty("template");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("gives a plain message, not raw JSON, when still busy", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => busy()));
    const p = generateTemplate(input);
    const check = expect(p).rejects.toThrow(/busy right now/);
    await vi.runAllTimersAsync();
    await check;
  });
});
