import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import { projectsRouter } from "./routes/projects.js";
import { impactRouter } from "./routes/impact.js";
import { githubRouter } from "./routes/github.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8000;

app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
    credentials: true,
  })
);

app.get("/", (req, res) => {
  res.json({ success: true, name: "API Change Impact Analyzer Backend", status: "running" });
});

app.get("/health", (req, res) => {
  res.status(200).json({ success: true, message: "OK" });
});

app.use("/api/projects", projectsRouter);
app.use("/api/impact", impactRouter);
app.use("/api/github", githubRouter);

app.listen(PORT, () => {
  console.log(`Backend Server is running on port ${PORT}`);
});

