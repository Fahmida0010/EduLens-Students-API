import { GoogleGenAI } from "@google/genai";
import { extractedDeltaSchema } from "../schemas/student.schema.js";
import type { ExtractedProfileDelta } from "../types/student.types.js";

const EMPTY_DELTA: ExtractedProfileDelta = {
  skills: [],
  interests: [],
  experiences: [],
  goals: [],
  droppedItems: [],
};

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

export function ruleBasedFallback(note: string): ExtractedProfileDelta {
  const lower = note.toLowerCase();
  const delta: ExtractedProfileDelta = {
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
    droppedItems: [],
  };

  const skillKeywords = ["typescript", "javascript", "node.js", "react", "next.js", "postgresql", "python", "sql"];
  for (const kw of skillKeywords) {
    if (lower.includes(kw)) delta.skills.push(kw);
  }

  if (lower.includes("built ") || lower.includes("bot") || lower.includes("app")) {
    delta.experiences.push(note.slice(0, 120));
  }
  if (lower.includes("internship") || lower.includes("role") || lower.includes("career")) {
    delta.goals.push(note.slice(0, 120));
  }

  const dropMatch = note.match(/dropped\s+([a-z0-9\s-]+)/i);
  if (dropMatch?.[1]) {
    delta.droppedItems.push(dropMatch[1].trim());
  }

  return delta;
}

export async function extractProfileDelta(
  note: string,
  options?: { apiKey?: string; forceRawResponse?: string }
): Promise<{ delta: ExtractedProfileDelta; source: "gemini" | "fallback" }> {
  if (options?.forceRawResponse !== undefined) {
    try {
      return { delta: parseAndValidateExtraction(options.forceRawResponse), source: "gemini" };
    } catch {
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
      "Put items the student quit, left, or no longer wants in droppedItems.",
      `Note: ${note}`,
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const text = response.text ?? "";
    return { delta: parseAndValidateExtraction(text), source: "gemini" };
  } catch {
    return { delta: ruleBasedFallback(note), source: "fallback" };
  }
}