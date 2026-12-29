import { GoogleGenAI } from "@google/genai";
import { ExtractedProfileDelta } from "../types/student.types";
import { extractedDeltaSchema } from "../schemas/student.schema";

const GEMINI_PRIMARY_MODEL = "gemini-3.5-flash";
const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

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

const SKILL_MAP: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\btypescript\b/i, label: "TypeScript" },
  { pattern: /\bjavascript\b/i, label: "JavaScript" },
  { pattern: /\b(?:node\.?js|nodejs)\b/i, label: "Node.js" },
  { pattern: /\bexpress(?:\.js)?\b/i, label: "Express" },
  { pattern: /\bnext\.?js\b/i, label: "Next.js" },
  { pattern: /\breact(?:\.js)?\b/i, label: "React" },
  { pattern: /\bpostgresql|\bpostgres\b/i, label: "PostgreSQL" },
  { pattern: /\bmongodb\b/i, label: "MongoDB" },
  { pattern: /\bmy\s*sql\b/i, label: "MySQL" },
  { pattern: /\bprisma\b/i, label: "Prisma" },
  { pattern: /\bpython\b/i, label: "Python" },
  { pattern: /\bsql\b/i, label: "SQL" },
  { pattern: /\bdocker\b/i, label: "Docker" },
  { pattern: /\bredis\b/i, label: "Redis" },
  { pattern: /\bai\s*(?:development|chatbots?|agents?)\b/i, label: "AI development" },
];

const INTEREST_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bremote\s+work\b/i, label: "remote work" },
  { pattern: /\bfull[\s-]?stack(?:\s+development)?\b/i, label: "fullstack development" },
  { pattern: /\bfrontend(?:\s+development)?\b/i, label: "frontend development" },
  { pattern: /\bbackend(?:\s+development)?\b/i, label: "backend development" },
  { pattern: /\bopen[\s-]?source\b/i, label: "open source" },
  { pattern: /\bui\/?ux\b/i, label: "UI/UX" },
];

function dedupeClean(items: string[], maxLen = 120): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of items) {
    const clean = item
      .replace(/^[\s"'`•-]+|[\s"'`.,;!?-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!clean || clean.length > maxLen) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function splitIntoClauses(note: string): string[] {
  return note
    .split(/(?:,|;|\.\s+|\band\s+(?=(?:i\s+)?(?:want|aim|plan|hope|built|created|made|developed|shipped|worked|dropped|left|quit|stopped)\b)|\b(?:but|however)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

export function ruleBasedFallback(note: string): ExtractedProfileDelta {
  const delta: ExtractedProfileDelta = {
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
    droppedItems: [],
  };

  for (const { pattern, label } of SKILL_MAP) {
    if (pattern.test(note)) {
      delta.skills.push(label);
    }
  }

  for (const { pattern, label } of INTEREST_PATTERNS) {
    if (pattern.test(note)) {
      delta.interests.push(label);
    }
  }

  for (const clause of splitIntoClauses(note)) {
    const dropMatch = clause.match(/^(?:i\s+)?(?:dropped|left|quit|stopped)\s+(.+)$/i);
    if (dropMatch?.[1]) {
      delta.droppedItems.push(dropMatch[1]);
      continue;
    }

    const goalMatch = clause.match(
      /^(?:(?:and\s+)?now\s+)?(?:i\s+)?(?:want|aim|plan to|hope to|looking for|seeking)\s+(.+)$/i
    );
    if (goalMatch?.[1]) {
      delta.goals.push(goalMatch[1]);
      continue;
    }

    const expMatch = clause.match(
      /^(?:i\s+)?((?:built|created|made|developed|shipped|worked on|interned at|contributed to)\s+.+)$/i
    );
    if (expMatch?.[1]) {
      delta.experiences.push(expMatch[1]);
      continue;
    }

    const interestMatch = clause.match(
      /^(?:i\s+)?(?:am\s+)?(?:interested in|curious about|enjoy|love)\s+(.+)$/i
    );
    if (interestMatch?.[1]) {
      delta.interests.push(interestMatch[1]);
    }
  }

  return {
    skills: dedupeClean(delta.skills, 50),
    interests: dedupeClean(delta.interests, 60),
    experiences: dedupeClean(delta.experiences, 110),
    goals: dedupeClean(delta.goals, 100),
    droppedItems: dedupeClean(delta.droppedItems, 80),
  };
}

async function callGeminiModel(
  ai: GoogleGenAI,
  model: string,
  prompt: string,
  timeoutMs = 12000
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0,
        abortSignal: controller.signal,
      },
    });
    return response.text ?? "";
  } finally {
    clearTimeout(timer);
  }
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

  const ai = new GoogleGenAI({ apiKey });
  const prompt = [
    "You are a strict information extraction parser.",
    "Extract ONLY facts that are EXPLICITLY stated in the student note below.",
    "",
    "CRITICAL RULES:",
    "- DO NOT invent, assume, infer, expand, or add ANY skills, interests, experiences, or goals that are not literally mentioned in the note.",
    "- If a category is not explicitly mentioned in the note, return an empty array [] for it.",
    "- Keep skills concise tech/domain names explicitly present in the note.",
    "- Keep experiences as short action phrases explicitly present in the note.",
    "- Keep goals as target roles/outcomes explicitly present in the note.",
    "- Put explicitly dropped/left/quit items in droppedItems.",
    "- Example: If the note is \"frontend developer job\", return:",
    '  {"skills":[],"interests":[],"experiences":[],"goals":["frontend developer job"],"droppedItems":[]}',
    "- Return ONLY valid JSON with exact keys: skills, interests, experiences, goals, droppedItems (each an array of strings).",
    "",
    `Student note: ${JSON.stringify(note)}`,
  ].join("\n");

  for (const model of [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]) {
    try {
      const text = await callGeminiModel(ai, model, prompt);
      return { delta: parseAndValidateExtraction(text), source: "gemini" };
    } catch (err) {
      console.warn(`Gemini extraction failed on ${model}:`, err);
    }
  }

  return { delta: ruleBasedFallback(note), source: "fallback" };
}