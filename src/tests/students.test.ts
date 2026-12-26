import { describe, expect, it } from "vitest";
import { extractProfileDelta } from "../src/services/extractor.service.js";
import { mergeField } from "../src/services/profile.service.js";
import { noteUpdateSchema } from "../src/schemas/student.schema.js";

describe("EduLens assessment checks", () => {
  it("merges new skills without duplicates and removes dropped items", () => {
    const res = mergeField(
      ["TypeScript", "Biology Club"],
      ["typescript", "PostgreSQL"],
      ["Biology Club"]
    );
    expect(res.merged).toEqual(["TypeScript", "PostgreSQL"]);
    expect(res.added).toEqual(["PostgreSQL"]);
    expect(res.removed).toEqual(["Biology Club"]);
  });

  it("rejects empty or oversized notes", () => {
    expect(noteUpdateSchema.safeParse({ note: "   " }).success).toBe(false);
    expect(noteUpdateSchema.safeParse({ note: "a".repeat(1600) }).success).toBe(false);
  });

  it("falls back cleanly when AI returns malformed JSON", async () => {
    const result = await extractProfileDelta(
      "Built a Discord bot in TypeScript and want a backend internship",
      { forceRawResponse: "{ broken json" }
    );
    expect(result.source).toBe("fallback");
    expect(result.delta.skills).toContain("typescript");
  });
});