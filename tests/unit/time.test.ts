import { afterEach, describe, expect, it } from "vitest";
import { InvalidTestTimeError, resolveLogicalNow } from "@/lib/time";

describe("resolveLogicalNow", () => {
  const originalTestMode = process.env.TEST_MODE;

  afterEach(() => {
    if (originalTestMode === undefined) {
      delete process.env.TEST_MODE;
    } else {
      process.env.TEST_MODE = originalTestMode;
    }
  });

  it("uses system time when TEST_MODE is not enabled even if x-test-now-ms is provided", () => {
    process.env.TEST_MODE = "0";
    const headers = new Headers({ "x-test-now-ms": "1000" });
    const before = Date.now();
    const resolved = resolveLogicalNow(headers).getTime();
    const after = Date.now();

    expect(resolved).toBeGreaterThanOrEqual(before);
    expect(resolved).toBeLessThanOrEqual(after);
  });

  it("uses system time when TEST_MODE=1 and x-test-now-ms is absent", () => {
    process.env.TEST_MODE = "1";
    const headers = new Headers();
    const before = Date.now();
    const resolved = resolveLogicalNow(headers).getTime();
    const after = Date.now();

    expect(resolved).toBeGreaterThanOrEqual(before);
    expect(resolved).toBeLessThanOrEqual(after);
  });

  it("uses x-test-now-ms when TEST_MODE=1 and header is valid", () => {
    process.env.TEST_MODE = "1";
    const expectedMs = 1767225600000;
    const headers = new Headers({ "x-test-now-ms": String(expectedMs) });
    const resolved = resolveLogicalNow(headers);

    expect(resolved.getTime()).toBe(expectedMs);
    expect(resolved.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("rejects malformed x-test-now-ms values when TEST_MODE=1", () => {
    process.env.TEST_MODE = "1";
    for (const bad of ["", "abc", "NaN", "12.34", "Infinity", "9999999999999999999"]) {
      const headers = new Headers({ "x-test-now-ms": bad });
      expect(() => resolveLogicalNow(headers)).toThrow(InvalidTestTimeError);
    }
  });
});
