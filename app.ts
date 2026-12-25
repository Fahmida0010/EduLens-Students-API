import express, { Request, Response } from "express";

const app = express();

app.use(express.json());

// Health check route
app.get("/", (_req: Request, res: Response) => {
  res.json({ message: "EduLens API is running!" });
});

export default app;