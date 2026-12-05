import { describe, expect, it } from "vitest";
import { themeScript } from "./theme";

// Runs the pre-paint script against a fake page: saved choice × device setting → dark class on <html>.
function run(saved: string | null, deviceDark: boolean, storageThrows = false) {
  const classes = new Set<string>();
  const root = { classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) }, style: { colorScheme: "" } };
  const localStorage = { getItem: () => { if (storageThrows) throw new Error("blocked"); return saved; } };
  const matchMedia = () => ({ matches: deviceDark });
  new Function("document", "localStorage", "matchMedia", themeScript)({ documentElement: root }, localStorage, matchMedia);
  return { dark: classes.has("dark"), scheme: root.style.colorScheme };
}

describe("theme pre-paint script", () => {
  it("follows the device when nothing is saved or 'system' is saved", () => {
    expect(run(null, true)).toEqual({ dark: true, scheme: "dark" });
    expect(run(null, false)).toEqual({ dark: false, scheme: "light" });
    expect(run("system", true).dark).toBe(true);
  });

  it("a saved choice wins over the device", () => {
    expect(run("light", true)).toEqual({ dark: false, scheme: "light" });
    expect(run("dark", false)).toEqual({ dark: true, scheme: "dark" });
  });

  it("does not break the page when storage is blocked", () => {
    expect(() => run(null, true, true)).not.toThrow();
    expect(run(null, true, true).dark).toBe(false);
  });
});
