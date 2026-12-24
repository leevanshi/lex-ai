import { randomUUID } from "crypto";
import { Router } from "express";
import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { db, legalDocumentsTable, legalChunksTable, ingestionJobsTable } from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { aiService } from "../lib/ai";
import { config } from "../lib/config";
import { retrievalSystem } from "../lib/retrieval";
import { reranker } from "../lib/reranker";
import { buildLegalSafetyNote, evaluateLegalSafety } from "../lib/legalSafety";
import { ingestionPipeline } from "../lib/ingestion";
import { citationService } from "../lib/citations";
import { INSUFFICIENT_EVIDENCE_RESPONSE } from "../lib/prompts";
import type { RetrievalMetadata } from "../lib/legalTypes";
import { logger } from "../lib/logger";
import { userAiQuotaGuard } from "../lib/security";
import { getSchemaCapabilities } from "../lib/schemaCapabilities";

const router = Router();

const AskRequestSchema = z.object({
  question: z.string().trim().min(3, "Question must be at least 3 characters").max(4000),
  mode: z.enum(["citizen", "lawyer"]).default("citizen"),
  filters: z
    .object({
      jurisdiction: z.string().trim().max(100).optional(),
      documentType: z.string().trim().max(50).optional(),
      court: z.string().trim().max(120).optional(),
      actName: z.string().trim().max(160).optional(),
      sectionNumber: z.string().trim().max(40).optional(),
    })
    .optional(),
});

const IngestRequestSchema = z
  .object({
    url: z.string().url().optional(),
    text: z.string().min(20).optional(),
    format: z.enum(["pdf", "html", "txt"]).default("txt"),
    metadata: z.object({
      title: z.string().trim().min(2).max(300),
      documentType: z.string().trim().min(2).max(60),
      sourceUrl: z.string().url().optional(),
      sourceName: z.string().trim().max(200).optional(),
      jurisdiction: z.string().trim().max(100).optional(),
      court: z.string().trim().max(120).optional(),
      legislation: z.string().trim().max(200).optional(),
      actName: z.string().trim().max(200).optional(),
      version: z.string().trim().max(50).optional(),
      language: z.string().trim().max(20).optional(),
    }),
  })
  .refine((data) => Boolean(data.text || data.url), {
    message: "Either 'text' or 'url' must be provided for ingestion.",
  });

function computeConfidence(scores: number[]): number {
  if (scores.length === 0) return 0;
  const top = scores[0];
  const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  return Number(Math.min(1, Math.max(0, 0.6 * top + 0.4 * avg)).toFixed(3));
}

function buildAskPayload(params: {
  requestId: string;
  question: string;
  mode: "citizen" | "lawyer";
  answer: string;
  citations: ReturnType<typeof citationService.validateAndFormat>["citations"];
  verifiedSources: ReturnType<typeof citationService.validateAndFormat>["verifiedSources"];
  rankedSources: Awaited<ReturnType<typeof retrievalSystem.retrieveRelevantSources>>;
  safety: ReturnType<typeof evaluateLegalSafety>;
  disclaimer: string;
  retrievalMetadata: RetrievalMetadata;
  hasSufficientEvidence: boolean;
}) {
  const confidence = params.hasSufficientEvidence
    ? computeConfidence(params.rankedSources.map((s) => s.score))
    : 0;

  return {
    requestId: params.requestId,
    question: params.question,
    mode: params.mode,
    answer: params.answer,
    summary: params.hasSufficientEvidence
      ? "LexAI reviewed the verified legal sources and grounded this response in the retrieved provisions."
      : "No sufficiently relevant legal sources were matched in the knowledge base for this question.",
    citations: params.citations,
    sources: params.verifiedSources,
    confidence,
    retrievalMetadata: params.retrievalMetadata,
    relevantLaw: params.rankedSources.map((source) => ({
      title: source.title,
      actName: source.actName || source.title,
      section: source.section,
      subsection: source.subsection,
      documentType: source.documentType,
      jurisdiction: source.jurisdiction,
      sourceUrl: source.sourceUrl,
      relevanceScore: Number((source.score ?? 0).toFixed(3)),
    })),
    safety: params.safety,
    disclaimer: params.disclaimer,
    clarifyingQuestions: params.safety.clarityQuestions,
    hasSufficientEvidence: params.hasSufficientEvidence,
  };
}

router.post("/ask", requireAuth, async (req, res): Promise<void> => {
  const startedAt = Date.now();
  const parsed = AskRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid request payload",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { question, mode, filters } = parsed.data;
  const clerkUserId = ((req as any).clerkUserId as string) || req.ip || "anonymous";
  const quota = userAiQuotaGuard.checkAndConsume(clerkUserId);
  if (!quota.allowed) {
    res.status(429).json({
      error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
    });
    return;
  }

  try {
    const candidateLimit = Math.max(config.RETRIEVAL_TOP_K * 3, 15);
    const rawSources = await retrievalSystem.retrieveRelevantSources(question, {
      ...filters,
      limit: candidateLimit,
      minScore: config.RETRIEVAL_MIN_SIMILARITY,
    });

    const { sources: rankedSources, providerUsed } = await reranker.rerankAsync(
      question,
      rawSources,
      { topK: config.RETRIEVAL_TOP_K }
    );

    const safety = evaluateLegalSafety(question);
    const disclaimer = buildLegalSafetyNote(question);
    const hasSufficientEvidence = rankedSources.length > 0;

    const retrievalMetadata: RetrievalMetadata = {
      strategy: "hybrid_rrf",
      totalCandidates: rawSources.length,
      returnedCount: rankedSources.length,
      rerankerProvider: providerUsed,
      topK: config.RETRIEVAL_TOP_K,
      vectorWeight: config.RETRIEVAL_VECTOR_WEIGHT,
      keywordWeight: config.RETRIEVAL_KEYWORD_WEIGHT,
      minSimilarity: config.RETRIEVAL_MIN_SIMILARITY,
      latencyMs: Date.now() - startedAt,
    };

    if (!hasSufficientEvidence) {
      res.json(
        buildAskPayload({
          requestId: randomUUID(),
          question,
          mode,
          answer: INSUFFICIENT_EVIDENCE_RESPONSE,
          citations: [],
          verifiedSources: [],
          rankedSources: [],
          safety,
          disclaimer,
          retrievalMetadata,
          hasSufficientEvidence: false,
        })
      );
      return;
    }

    const aiRes = await aiService.answerLegalQuestion(question, rankedSources, {
      mode,
      safety,
      disclaimer,
    });

    const validated = citationService.validateAndFormat(aiRes.content, rankedSources);
    retrievalMetadata.latencyMs = Date.now() - startedAt;

    res.json(
      buildAskPayload({
        requestId: aiRes.requestId,
        question,
        mode,
        answer: validated.answer,
        citations: validated.citations,
        verifiedSources: validated.verifiedSources,
        rankedSources,
        safety,
        disclaimer,
        retrievalMetadata,
        hasSufficientEvidence: true,
      })
    );
  } catch (error: any) {
    logger.error({ err: error }, "Legal ask error");
    if (error?.name === "AIRateLimitError" || error?.status === 429 || error?.code === "insufficient_quota") {
      res.status(429).json({ error: "AI quota exceeded or rate limit reached. Please try again later." });
      return;
    }
    res.status(500).json({ error: "Failed to answer legal question" });
  }
});

router.post("/ask/stream", requireAuth, async (req, res): Promise<void> => {
  const startedAt = Date.now();
  const parsed = AskRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid request payload",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { question, mode, filters } = parsed.data;
  const clerkUserId = ((req as any).clerkUserId as string) || req.ip || "anonymous";
  const quota = userAiQuotaGuard.checkAndConsume(clerkUserId);
  if (!quota.allowed) {
    res.status(429).json({
      error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
    });
    return;
  }
  const requestId = randomUUID();

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    sendEvent("stage", { stage: "retrieving", message: "Searching legal statutes and precedents..." });

    const candidateLimit = Math.max(config.RETRIEVAL_TOP_K * 3, 15);
    const rawSources = await retrievalSystem.retrieveRelevantSources(question, {
      ...filters,
      limit: candidateLimit,
      minScore: config.RETRIEVAL_MIN_SIMILARITY,
    });
    if (clientClosed) return;

    sendEvent("stage", { stage: "reranking", message: "Ranking and verifying relevant provisions..." });

    const { sources: rankedSources, providerUsed } = await reranker.rerankAsync(
      question,
      rawSources,
      { topK: config.RETRIEVAL_TOP_K }
    );
    if (clientClosed) return;

    const safety = evaluateLegalSafety(question);
    const disclaimer = buildLegalSafetyNote(question);
    const hasSufficientEvidence = rankedSources.length > 0;

    const retrievalMetadata: RetrievalMetadata = {
      strategy: "hybrid_rrf",
      totalCandidates: rawSources.length,
      returnedCount: rankedSources.length,
      rerankerProvider: providerUsed,
      topK: config.RETRIEVAL_TOP_K,
      vectorWeight: config.RETRIEVAL_VECTOR_WEIGHT,
      keywordWeight: config.RETRIEVAL_KEYWORD_WEIGHT,
      minSimilarity: config.RETRIEVAL_MIN_SIMILARITY,
      latencyMs: Date.now() - startedAt,
    };

    if (!hasSufficientEvidence) {
      sendEvent("delta", { text: INSUFFICIENT_EVIDENCE_RESPONSE });
      sendEvent(
        "final",
        buildAskPayload({
          requestId,
          question,
          mode,
          answer: INSUFFICIENT_EVIDENCE_RESPONSE,
          citations: [],
          verifiedSources: [],
          rankedSources: [],
          safety,
          disclaimer,
          retrievalMetadata,
          hasSufficientEvidence: false,
        })
      );
      if (!res.writableEnded) res.end();
      return;
    }

    sendEvent("stage", { stage: "generating", message: "Drafting grounded legal analysis..." });

    let fullAnswer = "";
    for await (const chunk of aiService.streamLegalQuestion(question, rankedSources, {
      mode,
      safety,
      disclaimer,
    })) {
      if (clientClosed || res.writableEnded || res.destroyed) break;
      fullAnswer += chunk;
      sendEvent("delta", { text: chunk });
    }
    if (clientClosed) return;

    const validated = citationService.validateAndFormat(fullAnswer, rankedSources);
    retrievalMetadata.latencyMs = Date.now() - startedAt;

    sendEvent(
      "final",
      buildAskPayload({
        requestId,
        question,
        mode,
        answer: validated.answer,
        citations: validated.citations,
        verifiedSources: validated.verifiedSources,
        rankedSources,
        safety,
        disclaimer,
        retrievalMetadata,
        hasSufficientEvidence: true,
      })
    );
    if (!res.writableEnded) res.end();
  } catch (error: any) {
    logger.error({ err: error, requestId }, "Legal ask stream error");
    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      sendEvent("error", { error: "Failed to stream legal response. Please try again." });
      res.end();
    }
  }
});

router.post("/ingest", requireAuth, async (req, res): Promise<void> => {
  try {
    const parsed = IngestRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid ingestion request",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { url, text, format, metadata } = parsed.data;
    const result = await ingestionPipeline.processDocument({ url, text, format }, metadata);

    if (result.status === "FAILED") {
      res.status(422).json(result);
      return;
    }

    res.status(result.status === "SKIPPED" ? 200 : 201).json(result);
  } catch (error: any) {
    logger.error({ err: error }, "Legal ingestion error");
    res.status(500).json({ error: "Failed to ingest legal document" });
  }
});

router.get("/legal/sources", requireAuth, async (_req, res): Promise<void> => {
  try {
    const rows = await db
      .select({
        id: legalDocumentsTable.id,
        title: legalDocumentsTable.title,
        documentType: legalDocumentsTable.documentType,
        jurisdiction: legalDocumentsTable.jurisdiction,
        court: legalDocumentsTable.court,
        actName: legalDocumentsTable.actName,
        version: legalDocumentsTable.version,
        sourceUrl: legalDocumentsTable.sourceUrl,
        sourceName: legalDocumentsTable.sourceName,
        language: legalDocumentsTable.language,
        createdAt: legalDocumentsTable.createdAt,
        chunkCount: sql<number>`count(${legalChunksTable.id})::int`,
      })
      .from(legalDocumentsTable)
      .leftJoin(legalChunksTable, eq(legalChunksTable.documentId, legalDocumentsTable.id))
      .where(eq(legalDocumentsTable.status, "active"))
      .groupBy(legalDocumentsTable.id)
      .orderBy(desc(legalDocumentsTable.createdAt))
      .limit(100);

    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        documentType: r.documentType,
        jurisdiction: r.jurisdiction || "India",
        court: r.court || null,
        actName: r.actName || null,
        version: r.version || null,
        sourceUrl: r.sourceUrl || null,
        sourceName: r.sourceName || null,
        language: r.language,
        chunkCount: Number(r.chunkCount ?? 0),
        createdAt: r.createdAt.toISOString(),
      }))
    );
  } catch (error: any) {
    logger.error({ err: error }, "List legal sources error");
    res.status(500).json({ error: "Failed to fetch indexed legal sources" });
  }
});

router.get("/ingest/jobs", requireAuth, async (_req, res): Promise<void> => {
  try {
    const caps = await getSchemaCapabilities();
    if (!caps.ingestionJobsTable) {
      res.json([]);
      return;
    }

    const jobs = await db
      .select()
      .from(ingestionJobsTable)
      .orderBy(desc(ingestionJobsTable.startedAt))
      .limit(20);

    res.json(
      jobs.map((j) => ({
        id: j.id,
        documentId: j.documentId || null,
        title: j.title,
        documentType: j.documentType,
        sourceUrl: j.sourceUrl || null,
        status: j.status,
        retryCount: j.retryCount,
        totalChunks: j.totalChunks,
        durationMs: j.durationMs ?? null,
        errorReason: j.errorReason || null,
        startedAt: j.startedAt.toISOString(),
        completedAt: j.completedAt ? j.completedAt.toISOString() : null,
      }))
    );
  } catch (error: any) {
    logger.error({ err: error }, "List ingestion jobs error");
    res.status(500).json({ error: "Failed to fetch ingestion jobs" });
  }
});

export default router;
