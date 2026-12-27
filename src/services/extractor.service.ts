import { GoogleGenAI } from "@google/genai";
import { ExtractedProfileDelta } from "../types/student.types";
import { extractedDeltaSchema } from "../schemas/student.schema";

function stripCodeFences(raw: string): string {
  return raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export function parseAndValidateExtraction(rawText: string): ExtractedProfileDelta {
  const cleaned = stripCodeFences(rawText);
  const parsed: unknown = JSON.parse(cleaned);
  const validated = extractedDeltaSchema.safeParse(parsed);

  if (!validated.success) {
    throw new Error("AI response failed schema validation");
  }
  return validated.data;
}

const SKILL_KEYWORDS = [
  "typescript",
  "javascript",
  "node.js",
  "nodejs",
  "express",
  "next.js",
  "react",
  "postgresql",
  "mongodb",
  "prisma",
  "python",
  "sql",
  "docker",
  "redis",
];

function dedupeClean(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function ruleBasedFallback(note: string): ExtractedProfileDelta {
  const lower = note.toLowerCase();
  const delta: ExtractedProfileDelta = {
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
    droppedItems: [],
  };

  for (const kw of SKILL_KEYWORDS) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(lower)) {
      delta.skills.push(kw === "nodejs" ? "node.js" : kw);
    }
  }

  const clauses = note
    .split(/\s*(?:,|;|\band\b|\bbut\b|\.\s+)\s*/i)
    .map((c) => c.replace(/[.]+$/, "").trim())
    .filter(Boolean);

  for (const clause of clauses) {
    const dropMatch = clause.match(/^(?:i\s+)?(?:dropped|left|quit|stopped)\s+(.+)$/i);
    if (dropMatch?.[1]) {
      delta.droppedItems.push(dropMatch[1].trim());
      continue;
    }

    const goalMatch = clause.match(
      /^(?:(?:and\s+)?now\s+)?(?:i\s+)?(?:want|aim|plan to|hope to|looking for|seeking)\s+(.+)$/i
    );
    if (goalMatch?.[1]) {
      delta.goals.push(goalMatch[1].trim());
      continue;
    }

    const expMatch = clause.match(
      /^(?:i\s+)?(?:built|created|made|developed|shipped|worked on|interned at)\s+(.+)$/i
    );
    if (expMatch?.[1]) {
      delta.experiences.push(clause.trim());
      continue;
    }

    if (/\b(interested in|curious about|enjoy|love)\s+/i.test(clause)) {
      delta.interests.push(clause.trim());
    }
  }

  return {
    skills: dedupeClean(delta.skills),
    interests: dedupeClean(delta.interests),
    experiences: dedupeClean(delta.experiences),
    goals: dedupeClean(delta.goals),
    droppedItems: dedupeClean(delta.droppedItems),
  };
}

export async function extractProfileDelta(
  note: string,
  options?: { apiKey?: string; forceRawResponse?: string }
): Promise<{ delta: ExtractedProfileDelta; source: "gemini" | "fallback" }> {
  if (options?.forceRawResponse !== undefined) {
    try {
      return { delta: parseAndValidateExtraction(options.forceRawResponse), source: "gemini" };
    } catch (err) {
      console.warn("Gemini forced response validation failed, using fallback:", err);
      return { delta: ruleBasedFallback(note), source: "fallback" };
    }
  }

  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { delta: ruleBasedFallback(note), source: "fallback" };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "Extract structured student profile updates from this short note.",
      "Return ONLY valid JSON with keys: skills, interests, experiences, goals, droppedItems (each an array of short strings).",
      "Keep experiences concise (e.g. 'built a Discord bot in TypeScript'), not the entire note.",
      "Put items the student quit, left, or no longer wants in droppedItems.",
      `Note: ${note}`,
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const text = response.text ?? "";
    return { delta: parseAndValidateExtraction(text), source: "gemini" };
  } catch (err) {
    console.warn("Gemini extraction failed, falling back to rule-based parser:", err);
    return { delta: ruleBasedFallback(note), source: "fallback" };
  }
}