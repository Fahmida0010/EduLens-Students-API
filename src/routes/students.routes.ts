// src/routes/students.routes.ts
import { Router } from "express";
import {
  getStudentProfileHandler,
  postStudentUpdate,
} from "../controllers/students.controller.js";

export const studentsRouter = Router();

studentsRouter.post("/:id/updates", postStudentUpdate);
studentsRouter.get("/:id/profile", getStudentProfileHandler);
