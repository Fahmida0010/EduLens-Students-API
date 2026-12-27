import { Router } from "express";
import { getStudentProfileHandler, postStudentUpdate } from "../controllers/students.controller";


export const studentsRouter = Router();

studentsRouter.post("/:id/updates", postStudentUpdate);
studentsRouter.get("/:id/profile", getStudentProfileHandler
);
