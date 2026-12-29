import type { Request, Response } from "express";
import { noteUpdateSchema, studentIdSchema } from "../schemas/student.schema";
import { applyStudentNoteUpdate, getStudentProfile } from "../services/profile.service";
import type { ProfileField } from "../types/student.types";

const PROFILE_FIELDS: ProfileField[] = ["skills", "interests", "experiences", "goals"];

function hasProfileChanges(result: Awaited<ReturnType<typeof applyStudentNoteUpdate>>): boolean {
  const latest = result.recentChanges[0];
  if (!latest) return false;

  return PROFILE_FIELDS.some(
    (field) =>
      (latest.added[field]?.length ?? 0) > 0 || (latest.removed[field]?.length ?? 0) > 0
  );
}

export async function postStudentUpdate(req: Request, res: Response): Promise<void> {
  const idCheck = studentIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: "Invalid student id", details: idCheck.error.flatten() });
    return;
  }

  const bodyCheck = noteUpdateSchema.safeParse(req.body);
  if (!bodyCheck.success) {
    res.status(400).json({ error: "Invalid note payload", details: bodyCheck.error.flatten() });
    return;
  }

  try {
    const result = await applyStudentNoteUpdate(idCheck.data, bodyCheck.data.note);
    const updated = hasProfileChanges(result);

    res.status(200).json({
      message: updated
        ? "Profile updated successfully"
        : "No new changes detected; profile is already up to date",
      updated,
      ...result,
    });
  } catch (err) {
    console.error("POST /students/:id/updates error:", err);
    res.status(500).json({ error: "Failed to process student update" });
  }
}

export async function getStudentProfileHandler(req: Request, res: Response): Promise<void> {
  const idCheck = studentIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: "Invalid student id", details: idCheck.error.flatten() });
    return;
  }

  try {
    const profile = await getStudentProfile(idCheck.data);
    if (!profile) {
      res.status(404).json({ error: "Student profile not found" });
      return;
    }
    res.status(200).json({
      message: "Profile data retrieved successfully",
      ...profile,
    });
  } catch (err) {
    console.error("GET /students/:id/profile error:", err);
    res.status(500).json({ error: "Failed to fetch student profile" });
  }
}