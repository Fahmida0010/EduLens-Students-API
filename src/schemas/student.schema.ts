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
    .min(5, "Note must be at least 5 characters")
    .max(1500, "Note must be 1500 characters or fewer")
    .refine(
      (value) => value.split(/\s+/).filter(Boolean).length >= 3,
      "Note must contain at least 3 words"
    ),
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