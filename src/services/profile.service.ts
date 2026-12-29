import { neon } from "@neondatabase/serverless";
import type {
  ChangeLogEntry,
  ExtractedProfileDelta,
  ProfileField,
  StudentProfile,
  StudentProfileResponse,
} from "../types/student.types.ts";
import { extractProfileDelta } from "./extractor.service.js";

const FIELDS: ProfileField[] = ["skills", "interests", "experiences", "goals"];

const SKILL_CANONICAL: Record<string, string> = {
  postgresql: "PostgreSQL",
  postgres: "PostgreSQL",
  mongodb: "MongoDB",
  "socket.io": "Socket.io",
  "next.js": "Next.js",
  nextjs: "Next.js",
  typescript: "TypeScript",
  javascript: "JavaScript",
  "node.js": "Node.js",
  nodejs: "Node.js",
  redis: "Redis",
  docker: "Docker",
  fastapi: "FastAPI",
  python: "Python",
  sql: "SQL",
  react: "React",
};

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^(?:a|an|the)\s+/i, "")
    .replace(/[^a-z0-9.+.#\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function canonicalizeItem(field: ProfileField, raw: string): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (field === "skills") {
    const mapped = SKILL_CANONICAL[clean.toLowerCase()];
    if (mapped) return mapped;
  }
  return clean;
}

export function mergeField(
  existing: string[],
  incoming: string[],
  droppedItems: string[],
  field: ProfileField = "skills"
): { merged: string[]; added: string[]; removed: string[] } {
  const dropKeys = new Set(droppedItems.map((d) => normalizeKey(d)).filter(Boolean));
  const removed: string[] = [];
  const kept: string[] = [];
  const seenKeys = new Set<string>();

  for (const item of existing) {
    const key = normalizeKey(item);
    if (!key) continue;

    if (dropKeys.has(key)) {
      removed.push(item);
      continue;
    }

    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    kept.push(canonicalizeItem(field, item));
  }

  const normalizedIncoming = incoming
    .map((raw) => canonicalizeItem(field, raw))
    .filter((clean) => Boolean(normalizeKey(clean)));

  // Latest-wins for goals when new goals are provided
  if (field === "goals" && normalizedIncoming.length > 0) {
    const nextGoals: string[] = [];
    const seenGoalKeys = new Set<string>();
    const addedGoals: string[] = [];

    for (const goal of normalizedIncoming) {
      const key = normalizeKey(goal);
      if (dropKeys.has(key) || seenGoalKeys.has(key)) continue;
      seenGoalKeys.add(key);
      nextGoals.push(goal);
      if (!seenKeys.has(key)) {
        addedGoals.push(goal);
      }
    }

    const removedGoals = kept.filter((oldGoal) => !seenGoalKeys.has(normalizeKey(oldGoal)));
    return {
      merged: nextGoals,
      added: addedGoals,
      removed: [...removed, ...removedGoals],
    };
  }

  const added: string[] = [];

  for (const clean of normalizedIncoming) {
    const key = normalizeKey(clean);
    if (dropKeys.has(key) || seenKeys.has(key)) continue;

    if (field === "experiences") {
      // Skip if an existing experience already covers this phrase
      const coveredByExisting = kept.some((existingItem) => {
        const existingKey = normalizeKey(existingItem);
        return existingKey === key || existingKey.includes(key);
      });
      if (coveredByExisting) continue;

      // Replace shorter existing experience phrases if the new one expands them
      const narrowerIndices: number[] = [];
      for (let i = 0; i < kept.length; i++) {
        const existingKey = normalizeKey(kept[i]);
        if (key.includes(existingKey)) {
          narrowerIndices.push(i);
        }
      }

      if (narrowerIndices.length > 0) {
        for (let i = narrowerIndices.length - 1; i >= 0; i--) {
          const idx = narrowerIndices[i];
          const [replaced] = kept.splice(idx, 1);
          seenKeys.delete(normalizeKey(replaced));
          removed.push(replaced);
        }
      }
    }

    seenKeys.add(key);
    kept.push(clean);
    added.push(clean);
  }

  return { merged: kept, added, removed };
}

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

export async function applyStudentNoteUpdate(
  studentId: string,
  note: string,
  extractorOverride?: { delta: ExtractedProfileDelta; source: "gemini" | "fallback" }
): Promise<StudentProfileResponse> {
  const sql = getSql();
  const cleanNote = note.trim();
  const normalizedNote = cleanNote.toLowerCase();

  // Check if the exact same note was already processed most recently
  const lastLogRows = await sql`
    SELECT id, student_id, note_text, extractor_source, created_at
    FROM profile_change_logs
    WHERE student_id = ${studentId}
    ORDER BY created_at DESC
    LIMIT 1
  `;

  if (
    !extractorOverride &&
    lastLogRows[0] &&
    String(lastLogRows[0].note_text).trim().toLowerCase() === normalizedNote
  ) {
    const existingRows = await sql`
      SELECT id, skills, interests, experiences, goals, updated_at
      FROM students
      WHERE id = ${studentId}
    `;

    if (existingRows[0]) {
      const profile: StudentProfile = {
        id: existingRows[0].id as string,
        skills: (existingRows[0].skills as string[]) ?? [],
        interests: (existingRows[0].interests as string[]) ?? [],
        experiences: (existingRows[0].experiences as string[]) ?? [],
        goals: (existingRows[0].goals as string[]) ?? [],
        updatedAt: String(existingRows[0].updated_at),
      };

      const emptyDelta: Record<ProfileField, string[]> = {
        skills: [],
        interests: [],
        experiences: [],
        goals: [],
      };

      const duplicateChange: ChangeLogEntry = {
        id: Number(lastLogRows[0].id),
        studentId: String(lastLogRows[0].student_id),
        noteText: String(lastLogRows[0].note_text),
        added: emptyDelta,
        removed: emptyDelta,
        extractorSource: lastLogRows[0].extractor_source === "fallback" ? "fallback" : "gemini",
        createdAt: String(lastLogRows[0].created_at),
      };

      return {
        profile,
        recentChanges: [duplicateChange],
      };
    }
  }

  const extracted = extractorOverride ?? (await extractProfileDelta(cleanNote));

  const existingRows = await sql`
    SELECT id, skills, interests, experiences, goals, updated_at
    FROM students
    WHERE id = ${studentId}
  `;

  const current = existingRows[0] ?? {
    id: studentId,
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
    updated_at: new Date().toISOString(),
  };

  const addedMap: Record<ProfileField, string[]> = {
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
  };
  const removedMap: Record<ProfileField, string[]> = {
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
  };
  const nextArrays: Record<ProfileField, string[]> = {
    skills: [],
    interests: [],
    experiences: [],
    goals: [],
  };

  for (const field of FIELDS) {
    const existingArr = Array.isArray(current[field]) ? (current[field] as string[]) : [];
    const incomingArr = extracted.delta[field] ?? [];
    const res = mergeField(existingArr, incomingArr, extracted.delta.droppedItems ?? [], field);
    nextArrays[field] = res.merged;
    addedMap[field] = res.added;
    removedMap[field] = res.removed;
  }

  const updatedStudentRows = await sql`
    INSERT INTO students (id, skills, interests, experiences, goals, updated_at)
    VALUES (
      ${studentId},
      ${JSON.stringify(nextArrays.skills)}::jsonb,
      ${JSON.stringify(nextArrays.interests)}::jsonb,
      ${JSON.stringify(nextArrays.experiences)}::jsonb,
      ${JSON.stringify(nextArrays.goals)}::jsonb,
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      skills = EXCLUDED.skills,
      interests = EXCLUDED.interests,
      experiences = EXCLUDED.experiences,
      goals = EXCLUDED.goals,
      updated_at = NOW()
    RETURNING id, skills, interests, experiences, goals, updated_at
  `;

  const insertedLogRows = await sql`
    INSERT INTO profile_change_logs (student_id, note_text, added, removed, extractor_source)
    VALUES (
      ${studentId},
      ${cleanNote},
      ${JSON.stringify(addedMap)}::jsonb,
      ${JSON.stringify(removedMap)}::jsonb,
      ${extracted.source}
    )
    RETURNING id, student_id, note_text, added, removed, extractor_source, created_at
  `;

  const studentRow = updatedStudentRows[0];
  const logRow = insertedLogRows[0];

  const profile: StudentProfile = {
    id: studentRow.id as string,
    skills: (studentRow.skills as string[]) ?? [],
    interests: (studentRow.interests as string[]) ?? [],
    experiences: (studentRow.experiences as string[]) ?? [],
    goals: (studentRow.goals as string[]) ?? [],
    updatedAt: String(studentRow.updated_at),
  };

  const latestChange: ChangeLogEntry = {
    id: Number(logRow.id),
    studentId: String(logRow.student_id),
    noteText: String(logRow.note_text),
    added: (logRow.added as Record<ProfileField, string[]>) ?? {
      skills: [],
      interests: [],
      experiences: [],
      goals: [],
    },
    removed: (logRow.removed as Record<ProfileField, string[]>) ?? {
      skills: [],
      interests: [],
      experiences: [],
      goals: [],
    },
    extractorSource: logRow.extractor_source === "fallback" ? "fallback" : "gemini",
    createdAt: String(logRow.created_at),
  };

  return {
    profile,
    recentChanges: [latestChange],
  };
}

export async function getStudentProfile(
  studentId: string
): Promise<StudentProfileResponse | null> {
  const sql = getSql();

  const rows = await sql`
    SELECT id, skills, interests, experiences, goals, updated_at
    FROM students
    WHERE id = ${studentId}
  `;
  if (!rows[0]) return null;

  const logs = await sql`
    SELECT id, student_id, note_text, added, removed, extractor_source, created_at
    FROM profile_change_logs
    WHERE student_id = ${studentId}
    ORDER BY created_at DESC
    LIMIT 15
  `;

  const profile: StudentProfile = {
    id: rows[0].id as string,
    skills: (rows[0].skills as string[]) ?? [],
    interests: (rows[0].interests as string[]) ?? [],
    experiences: (rows[0].experiences as string[]) ?? [],
    goals: (rows[0].goals as string[]) ?? [],
    updatedAt: String(rows[0].updated_at),
  };

  const recentChanges: ChangeLogEntry[] = logs.map((row) => ({
    id: Number(row.id),
    studentId: String(row.student_id),
    noteText: String(row.note_text),
    added: (row.added as Record<ProfileField, string[]>) ?? {
      skills: [],
      interests: [],
      experiences: [],
      goals: [],
    },
    removed: (row.removed as Record<ProfileField, string[]>) ?? {
      skills: [],
      interests: [],
      experiences: [],
      goals: [],
    },
    extractorSource: row.extractor_source === "fallback" ? "fallback" : "gemini",
    createdAt: String(row.created_at),
  }));

  return { profile, recentChanges };
}