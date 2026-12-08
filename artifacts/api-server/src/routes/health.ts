import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { HealthCheckResponse } from "@workspace/api-zod";
import { config } from "../lib/config";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

router.get("/health", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

router.get("/health/ready", async (_req, res) => {
  const startedAt = Date.now();
  let databaseStatus: "ok" | "error" = "ok";

  try {
    await db.execute(sql`SELECT 1`);
  } catch {
    databaseStatus = "error";
  }

  const status = databaseStatus === "ok" ? "ok" : "degraded";
  res.status(databaseStatus === "ok" ? 200 : 503).json({
    status,
    database: databaseStatus,
    providers: {
      ai: config.AI_PROVIDER,
      embeddings: config.EMBEDDING_PROVIDER,
      reranker: config.RERANKER_PROVIDER,
      storage: config.STORAGE_PROVIDER,
    },
    latencyMs: Date.now() - startedAt,
    timestamp: new Date().toISOString(),
  });
});

export default router;
