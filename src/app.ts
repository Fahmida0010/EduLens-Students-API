import express, { Request, Response } from "express";
import { studentsRouter } from "./routes/students.routes";

const app = express();

app.use(express.json());

// Health check route
app.get("/", (_req: Request, res: Response) => {
  res.json({ message: "EduLens API is running!" });
});

app.use("/students", studentsRouter);
export default app;