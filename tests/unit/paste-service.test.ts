import { describe, expect, it } from "vitest";
import { generatePasteId } from "@/lib/paste-service";
import { pasteIdSchema } from "@/lib/validation";

describe("generatePasteId", () => {
  it("generates unique URL-safe identifiers matching pasteIdSchema", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const id = generatePasteId();
      expect(pasteIdSchema.safeParse(id).success).toBe(true);
      seen.add(id);
    }
    expect(seen.size).toBe(200);
  });
});
