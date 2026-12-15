import { describe, expect, it } from "vitest";
import { createPasteSchema, pasteIdSchema } from "@/lib/validation";

describe("createPasteSchema", () => {
  it("accepts valid content without optional constraints and preserves whitespace", () => {
    const raw = "  Hello\n\tWorld  \n";
    const result = createPasteSchema.safeParse({ content: raw });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.content).toBe(raw);
      expect(result.data.ttl_seconds).toBeUndefined();
      expect(result.data.max_views).toBeUndefined();
    }
  });

  it("accepts valid ttl_seconds and max_views >= 1", () => {
    const result = createPasteSchema.safeParse({
      content: "test",
      ttl_seconds: 1,
      max_views: 1,
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing or empty content", () => {
    expect(createPasteSchema.safeParse({}).success).toBe(false);
    expect(createPasteSchema.safeParse({ content: "" }).success).toBe(false);
    expect(createPasteSchema.safeParse({ content: null }).success).toBe(false);
    expect(createPasteSchema.safeParse({ content: 123 }).success).toBe(false);
  });

  it("rejects invalid ttl_seconds values", () => {
    for (const ttl_seconds of [0, -1, 1.5, "60", null]) {
      const res = createPasteSchema.safeParse({ content: "ok", ttl_seconds });
      expect(res.success).toBe(false);
    }
  });

  it("rejects invalid max_views values", () => {
    for (const max_views of [0, -5, 2.5, "5", null]) {
      const res = createPasteSchema.safeParse({ content: "ok", max_views });
      expect(res.success).toBe(false);
    }
  });
});

describe("pasteIdSchema", () => {
  it("accepts URL-safe IDs and rejects unsafe characters", () => {
    expect(pasteIdSchema.safeParse("abc_123-XYZ").success).toBe(true);
    expect(pasteIdSchema.safeParse("").success).toBe(false);
    expect(pasteIdSchema.safeParse("../etc/passwd").success).toBe(false);
    expect(pasteIdSchema.safeParse("a".repeat(33)).success).toBe(false);
  });
});
