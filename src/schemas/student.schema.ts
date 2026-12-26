import { z } from "zod";

export const studentIdSchema = z
  .string()
  .trim()
  .min(1, "Student id is required")
  .max(100, "Student id is too long")
  .regex(/^[a-zA-Z0-9_-]+$/, "Student id may only contain letters, numbers, - and _");

export const noteUpdateSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, "Note must be at least 3 characters")
    .max(1500, "Note must be 1500 characters or fewer"),
});

const stringArraySchema = z
  .array(z.string().trim().min(1).max(120))
  .max(25)
  .default([]);

export const extractedDeltaSchema = z.object({
  skills: stringArraySchema,
  interests: stringArraySchema,
  experiences: stringArraySchema,
  goals: stringArraySchema,
  droppedItems: stringArraySchema,
});