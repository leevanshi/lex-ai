import path from "path";
import { Router, type IRouter, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { db } from "@workspace/db";
import {
  contractsTable,
  contractChunksTable,
  contractEmbeddingsTable,
  contractAnalysesTable,
  usersTable,
} from "@workspace/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { type ExtractedPage } from "../lib/documentProcessor";
import { extractDocumentWithMetadata } from "../lib/documentPipeline";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  assertUserOwnsObjectKey,
  MAX_UPLOAD_SIZE_BYTES,
  s3Service,
  validateFileMagicBytes,
  validateUploadMetadata,
} from "../lib/aws/s3Service";
import { aiService } from "../lib/ai";
import { embeddingService } from "../lib/ai/embeddings";
import { citationService } from "../lib/citations";
import { retrieveRelevantContractChunks } from "../lib/retrieval";
import { logger } from "../lib/logger";
import { cloudwatchService } from "../lib/aws/cloudwatchService";
import { config } from "../lib/config";
import { userAiQuotaGuard } from "../lib/security";
import { getSchemaCapabilities } from "../lib/schemaCapabilities";
import { legacyContractEmbeddingsTable, legacyContractsTable } from "../lib/legacyTables";

const router: IRouter = Router();

const baseContractSelection = {
  id: contractsTable.id,
  userId: contractsTable.userId,
  title: contractsTable.title,
  fileName: contractsTable.fileName,
  fileType: contractsTable.fileType,
  fileSize: contractsTable.fileSize,
  content: contractsTable.content,
  status: contractsTable.status,
  uploadedAt: contractsTable.uploadedAt,
  processedAt: contractsTable.processedAt,
};

function getContractSelection(includeStorageKey: boolean) {
  return includeStorageKey
    ? { ...baseContractSelection, storageKey: contractsTable.storageKey }
    : baseContractSelection;
}

function serializeContract<T extends Record<string, any>>(row: T) {
  return {
    ...row,
    storageKey: "storageKey" in row ? (row.storageKey ?? null) : null,
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype) || !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      cb(new Error("Unsupported file type. Only PDF, DOC, DOCX, and TXT files are allowed."));
      return;
    }
    cb(null, true);
  },
});

const UploadMetadataSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
});

const PresignUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(150),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE_BYTES),
});

const ConfirmUploadSchema = z.object({
  storageKey: z.string().trim().min(5).max(512),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(150),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE_BYTES),
  title: z.string().trim().min(1).max(300).optional(),
});

const ExplainClauseSchema = z.object({
  clause: z.string().trim().min(5, "Clause text must be at least 5 characters").max(10000),
});

const QueryContractSchema = z.object({
  question: z.string().trim().min(3, "Question must be at least 3 characters").max(4000),
});

const NegotiateClauseSchema = z.object({
  clause: z.string().trim().min(5, "Clause text must be at least 5 characters").max(10000),
  position: z.enum(["favorable", "unfavorable"]),
});

async function resolveAuthenticatedUser(req: Request, res: Response) {
  const clerkUserId = (req as any).clerkUserId as string | undefined;
  if (!clerkUserId) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  const users = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkId, clerkUserId))
    .limit(1);

  if (!users.length) {
    res.status(401).json({ error: "User not found" });
    return null;
  }

  return users[0];
}

function parsePositiveIntId(rawId: string | string[] | undefined): number | null {
  const raw = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

// Presigned S3/R2 upload URL (returns storageEnabled: false in zero-card STORAGE_PROVIDER=none mode)
router.post("/presign-upload", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const parsed = PresignUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid presign request" });
      return;
    }

    const validation = validateUploadMetadata(parsed.data);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    if (!s3Service.isEnabled()) {
      res.json({
        storageEnabled: false,
        fallbackEndpoint: "/api/contracts/upload",
      });
      return;
    }

    const presigned = await s3Service.createPresignedUploadUrl({
      userId: user.id,
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      fileSize: parsed.data.fileSize,
      folder: "contracts",
    });

    res.json({
      storageEnabled: true,
      ...presigned,
    });
  } catch (error) {
    logger.error({ err: error }, "Presign upload error");
    res.status(500).json({ error: "Failed to generate presigned upload URL" });
  }
});

// Confirm direct presigned S3/R2 upload and trigger page-aware extraction + indexing
router.post("/confirm-upload", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    if (!s3Service.isEnabled()) {
      res.status(400).json({ error: "Object storage is not enabled. Use POST /api/contracts/upload." });
      return;
    }

    const parsed = ConfirmUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid confirm request" });
      return;
    }

    if (!assertUserOwnsObjectKey(user.id, parsed.data.storageKey)) {
      res.status(403).json({ error: "Forbidden storage key" });
      return;
    }

    const fileBuffer = await s3Service.downloadBuffer(parsed.data.storageKey);
    if (!validateFileMagicBytes(fileBuffer, parsed.data.mimeType)) {
      await s3Service.deleteObject(parsed.data.storageKey).catch(() => {});
      res.status(400).json({ error: "Uploaded file signature does not match declared MIME type." });
      return;
    }

    const extracted = await extractDocumentWithMetadata({
      fileBuffer,
      mimeType: parsed.data.mimeType,
      userId: user.id,
      fileName: parsed.data.fileName,
      existingStorageKey: parsed.data.storageKey,
    });

    if (!extracted.fullText || extracted.fullText.length < 20) {
      res.status(422).json({ error: "Could not extract readable text from the uploaded file." });
      return;
    }

    const caps = await getSchemaCapabilities();
    const [contract] = caps.contractsStorageKey
      ? await db
          .insert(contractsTable)
          .values({
            userId: user.id,
            title: parsed.data.title || parsed.data.fileName,
            fileName: parsed.data.fileName,
            fileType: parsed.data.mimeType,
            fileSize: fileBuffer.length,
            storageKey: parsed.data.storageKey,
            content: extracted.fullText,
            status: "processing",
          })
          .returning(getContractSelection(true))
      : await db
          .insert(legacyContractsTable)
          .values({
            userId: user.id,
            title: parsed.data.title || parsed.data.fileName,
            fileName: parsed.data.fileName,
            fileType: parsed.data.mimeType,
            fileSize: fileBuffer.length,
            content: extracted.fullText,
            status: "processing",
          })
          .returning();

    processContract(contract.id, extracted.fullText, extracted.pages).catch((err) => {
      logger.error({ contractId: contract.id, err }, "Background contract processing failed");
    });

    res.status(201).json({
      contractId: contract.id,
      status: "processing",
      storageKey: parsed.data.storageKey,
      pageCount: extracted.pageCount,
    });
  } catch (error) {
    logger.error({ err: error }, "Confirm upload error");
    res.status(500).json({ error: "Failed to confirm contract upload" });
  }
});

// Upload contract (authenticated, user identity derived from verified Clerk session)
router.post("/upload", requireAuth, upload.single("file"), async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const metaParsed = UploadMetadataSchema.safeParse(req.body || {});
    if (!metaParsed.success) {
      res.status(400).json({ error: "Invalid upload metadata" });
      return;
    }

    if (!validateFileMagicBytes(req.file.buffer, req.file.mimetype)) {
      res.status(400).json({ error: "File contents do not match the declared file type." });
      return;
    }

    const extracted = await extractDocumentWithMetadata({
      fileBuffer: req.file.buffer,
      mimeType: req.file.mimetype,
      userId: user.id,
      fileName: req.file.originalname,
    });

    if (!extracted.fullText || extracted.fullText.length < 20) {
      res.status(422).json({ error: "Could not extract readable text from the uploaded file." });
      return;
    }

    const caps = await getSchemaCapabilities();
    const [contract] = caps.contractsStorageKey
      ? await db
          .insert(contractsTable)
          .values({
            userId: user.id,
            title: metaParsed.data.title || req.file.originalname,
            fileName: req.file.originalname,
            fileType: req.file.mimetype,
            fileSize: req.file.size,
            storageKey: extracted.storageKey || null,
            content: extracted.fullText,
            status: "processing",
          })
          .returning(getContractSelection(true))
      : await db
          .insert(legacyContractsTable)
          .values({
            userId: user.id,
            title: metaParsed.data.title || req.file.originalname,
            fileName: req.file.originalname,
            fileType: req.file.mimetype,
            fileSize: req.file.size,
            content: extracted.fullText,
            status: "processing",
          })
          .returning();

    processContract(contract.id, extracted.fullText, extracted.pages).catch((err) => {
      logger.error({ contractId: contract.id, err }, "Background contract processing failed");
    });

    res.status(201).json({
      contractId: contract.id,
      status: "processing",
      pageCount: extracted.pageCount,
    });
  } catch (error) {
    logger.error({ err: error }, "Contract upload error");
    res.status(500).json({ error: "Failed to upload contract" });
  }
});

// List contracts for the authenticated user
router.get("/", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const caps = await getSchemaCapabilities();
    const contracts = await db
      .select(getContractSelection(caps.contractsStorageKey))
      .from(contractsTable)
      .where(eq(contractsTable.userId, user.id))
      .orderBy(desc(contractsTable.uploadedAt));

    res.json(contracts.map(serializeContract));
  } catch (error) {
    logger.error({ err: error }, "Get contracts error");
    res.status(500).json({ error: "Failed to fetch contracts" });
  }
});

// Legacy user route protected with ownership verification
router.get("/user/:userId", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const requestedUserId = parsePositiveIntId(req.params.userId);
    if (!requestedUserId) {
      res.status(400).json({ error: "Invalid user ID" });
      return;
    }

    if (requestedUserId !== user.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const caps = await getSchemaCapabilities();
    const contracts = await db
      .select(getContractSelection(caps.contractsStorageKey))
      .from(contractsTable)
      .where(eq(contractsTable.userId, user.id))
      .orderBy(desc(contractsTable.uploadedAt));

    res.json(contracts.map(serializeContract));
  } catch (error) {
    logger.error({ err: error }, "Get contracts error");
    res.status(500).json({ error: "Failed to fetch contracts" });
  }
});

// Explain clause (authenticated + Zod validated)
router.post("/explain", requireAuth, async (req, res): Promise<void> => {
  try {
    const clerkUserId = ((req as any).clerkUserId as string) || req.ip || "anonymous";
    const quota = userAiQuotaGuard.checkAndConsume(clerkUserId);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
      });
      return;
    }

    const parsed = ExplainClauseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid clause payload" });
      return;
    }

    const explanation = await aiService.explainClause(parsed.data.clause);
    res.json({ explanation });
  } catch (error) {
    logger.error({ err: error }, "Explain clause error");
    res.status(500).json({ error: "Failed to explain clause" });
  }
});

// Generate negotiation suggestions (authenticated + Zod validated)
router.post("/negotiate", requireAuth, async (req, res): Promise<void> => {
  try {
    const clerkUserId = ((req as any).clerkUserId as string) || req.ip || "anonymous";
    const quota = userAiQuotaGuard.checkAndConsume(clerkUserId);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
      });
      return;
    }

    const parsed = NegotiateClauseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid negotiation payload" });
      return;
    }

    const suggestions = await aiService.generateNegotiationSuggestions(
      parsed.data.clause,
      parsed.data.position,
    );
    res.json(suggestions);
  } catch (error) {
    logger.error({ err: error }, "Negotiation suggestions error");
    res.status(500).json({ error: "Failed to generate suggestions" });
  }
});

// Get single contract (owner only)
router.get("/:id", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const caps = await getSchemaCapabilities();
    const [contract] = await db
      .select(getContractSelection(caps.contractsStorageKey))
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    res.json(serializeContract(contract));
  } catch (error) {
    logger.error({ err: error }, "Get contract error");
    res.status(500).json({ error: "Failed to fetch contract" });
  }
});

// Presigned download URL for stored raw contract (owner only)
router.get("/:id/download-url", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const caps = await getSchemaCapabilities();
    const [contract] = await db
      .select(getContractSelection(caps.contractsStorageKey))
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    const storageKey = "storageKey" in contract ? (contract.storageKey as string | null) : null;
    if (!storageKey || !s3Service.isEnabled()) {
      res.status(404).json({ error: "Original binary file is not stored in object storage." });
      return;
    }

    const presigned = await s3Service.createPresignedDownloadUrl({
      userId: user.id,
      storageKey,
      downloadFileName: contract.fileName,
    });

    res.json(presigned);
  } catch (error) {
    logger.error({ err: error }, "Presigned download URL error");
    res.status(500).json({ error: "Failed to generate download URL" });
  }
});

// Delete contract, chunks, embeddings, analyses, and S3/R2 object (owner only)
router.delete("/:id", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const caps = await getSchemaCapabilities();
    const [contract] = await db
      .select(getContractSelection(caps.contractsStorageKey))
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    const chunkRows = await db
      .select({ id: contractChunksTable.id })
      .from(contractChunksTable)
      .where(eq(contractChunksTable.contractId, contractId));

    const chunkIds = chunkRows.map((c) => c.id);
    if (chunkIds.length > 0) {
      await db.delete(contractEmbeddingsTable).where(inArray(contractEmbeddingsTable.chunkId, chunkIds));
    }
    await db.delete(contractChunksTable).where(eq(contractChunksTable.contractId, contractId));
    await db.delete(contractAnalysesTable).where(eq(contractAnalysesTable.contractId, contractId));
    await db.delete(contractsTable).where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    const storageKey = "storageKey" in contract ? (contract.storageKey as string | null) : null;
    if (storageKey && s3Service.isEnabled()) {
      await s3Service.deleteObject(storageKey).catch((err) => {
        logger.warn({ contractId, storageKey, err }, "Failed to delete S3/R2 object");
      });
    }

    res.status(204).send();
  } catch (error) {
    logger.error({ err: error }, "Delete contract error");
    res.status(500).json({ error: "Failed to delete contract" });
  }
});

function serializeContractAnalysis(record: typeof contractAnalysesTable.$inferSelect) {
  const result = (record.result && typeof record.result === "object" ? record.result : {}) as {
    riskLevel?: string;
    summary?: string;
    riskyClauses?: Array<{ text: string; risk: string; suggestion: string }>;
  };

  const riskLevel =
    record.riskLevel === "low" || record.riskLevel === "medium" || record.riskLevel === "high"
      ? record.riskLevel
      : result.riskLevel === "low" || result.riskLevel === "medium" || result.riskLevel === "high"
        ? result.riskLevel
        : "medium";

  return {
    id: record.id,
    riskLevel,
    summary: record.summary || result.summary || "",
    riskyClauses: Array.isArray(result.riskyClauses) ? result.riskyClauses : [],
    analyzedAt: record.createdAt.toISOString(),
  };
}

// Get latest saved risk analysis for a contract (owner only)
router.get("/:id/analysis", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const [contract] = await db
      .select({ id: contractsTable.id })
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    const [latest] = await db
      .select()
      .from(contractAnalysesTable)
      .where(
        and(
          eq(contractAnalysesTable.contractId, contractId),
          eq(contractAnalysesTable.userId, user.id),
          eq(contractAnalysesTable.analysisType, "review"),
        ),
      )
      .orderBy(desc(contractAnalysesTable.createdAt))
      .limit(1);

    if (!latest) {
      res.status(404).json({ error: "No saved analysis found for this contract" });
      return;
    }

    res.json(serializeContractAnalysis(latest));
  } catch (error) {
    logger.error({ err: error }, "Get contract analysis error");
    res.status(500).json({ error: "Failed to fetch contract analysis" });
  }
});

// Analyze contract (owner only, persists result in contract_analyses and reuses cached result unless force=true)
router.post("/:id/analyze", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const [contract] = await db
      .select({ id: contractsTable.id, content: contractsTable.content })
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    const forceRefresh = req.query.force === "true" || req.body?.force === true;
    if (!forceRefresh) {
      const [existing] = await db
        .select()
        .from(contractAnalysesTable)
        .where(
          and(
            eq(contractAnalysesTable.contractId, contractId),
            eq(contractAnalysesTable.userId, user.id),
            eq(contractAnalysesTable.analysisType, "review"),
          ),
        )
        .orderBy(desc(contractAnalysesTable.createdAt))
        .limit(1);

      if (existing) {
        res.json(serializeContractAnalysis(existing));
        return;
      }
    }

    const quota = userAiQuotaGuard.checkAndConsume(user.clerkId);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
      });
      return;
    }

    const analysis = await aiService.analyzeContract(contract.content);
    const [saved] = await db
      .insert(contractAnalysesTable)
      .values({
        contractId: contract.id,
        userId: user.id,
        analysisType: "review",
        result: analysis,
        summary: analysis.summary,
        riskLevel: analysis.riskLevel,
      })
      .returning();

    res.json(serializeContractAnalysis(saved));
  } catch (error) {
    logger.error({ err: error }, "Analyze contract error");
    res.status(500).json({ error: "Failed to analyze contract" });
  }
});

// RAG query against contract (owner only + pgvector retrieval + page citations + Zod validated)
router.post("/:id/query", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const quota = userAiQuotaGuard.checkAndConsume(user.clerkId);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
      });
      return;
    }

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const parsed = QueryContractSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid query payload" });
      return;
    }

    const [contract] = await db
      .select({ id: contractsTable.id, title: contractsTable.title })
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    const relevantChunks = await retrieveRelevantContractChunks(contractId, parsed.data.question, 5);
    if (relevantChunks.length === 0) {
      res.json({
        answer:
          "I could not find relevant sections in this contract to answer your question reliably.",
        sources: [],
        citations: [],
      });
      return;
    }

    const rawAnswer = await aiService.ragQuery(parsed.data.question, relevantChunks);
    const validated = citationService.validateContractCitations(rawAnswer, relevantChunks.length);
    const mappedSources = relevantChunks.map((c, idx) => ({
      citationNumber: idx + 1,
      contractTitle: contract.title,
      pageNumber: c.metadata?.pageNumber ?? 1,
      chunkIndex: c.metadata?.chunkIndex ?? idx,
      excerpt: c.content.slice(0, 220),
      relevanceScore: typeof c.score === "number" ? Number(c.score.toFixed(3)) : undefined,
    }));

    const citedSources = validated.citedNumbers
      .map((num) => mappedSources[num - 1])
      .filter((s): s is (typeof mappedSources)[number] => Boolean(s));

    res.json({
      answer: validated.answer,
      sources: mappedSources,
      citations: citedSources,
    });
  } catch (error) {
    logger.error({ err: error }, "RAG query error");
    res.status(500).json({ error: "Failed to process query" });
  }
});

// Re-run indexing/chunking/embedding for an uploaded contract (owner only)
router.post("/:id/reprocess", requireAuth, async (req, res): Promise<void> => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;

    const contractId = parsePositiveIntId(req.params.id);
    if (!contractId) {
      res.status(400).json({ error: "Invalid contract ID" });
      return;
    }

    const [contract] = await db
      .select({ id: contractsTable.id, content: contractsTable.content })
      .from(contractsTable)
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    if (!contract) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }

    if (!contract.content || contract.content.trim().length < 20) {
      res.status(422).json({ error: "Contract has no extractable text to reprocess." });
      return;
    }

    await db
      .update(contractsTable)
      .set({ status: "processing" })
      .where(and(eq(contractsTable.id, contractId), eq(contractsTable.userId, user.id)));

    processContract(contract.id, contract.content).catch((err) => {
      logger.error({ contractId: contract.id, err }, "Contract reprocessing failed");
    });

    res.status(202).json({
      contractId: contract.id,
      status: "processing",
    });
  } catch (error) {
    logger.error({ err: error }, "Reprocess contract error");
    res.status(500).json({ error: "Failed to start contract reprocessing" });
  }
});

// Background processing function preserving page numbers and storing both pgvector and JSON fallback
async function processContract(contractId: number, content: string, pages: ExtractedPage[] = []) {
  try {
    // Ensure idempotent cleanup if reprocessing a contract
    const existingChunks = await db
      .select({ id: contractChunksTable.id })
      .from(contractChunksTable)
      .where(eq(contractChunksTable.contractId, contractId));

    const existingChunkIds = existingChunks.map((c) => c.id);
    if (existingChunkIds.length > 0) {
      await db.delete(contractEmbeddingsTable).where(inArray(contractEmbeddingsTable.chunkId, existingChunkIds));
      await db.delete(contractChunksTable).where(eq(contractChunksTable.contractId, contractId));
    }

    const chunkEntries: Array<{ text: string; pageNumber: number }> = [];

    if (pages.length > 0) {
      for (const page of pages) {
        const pageChunks = await aiService.chunkText(page.text);
        for (const text of pageChunks) {
          chunkEntries.push({ text, pageNumber: page.pageNumber });
        }
      }
    } else {
      const chunks = await aiService.chunkText(content);
      for (const text of chunks) {
        chunkEntries.push({ text, pageNumber: 1 });
      }
    }

    const caps = await getSchemaCapabilities();
    const EMBED_BATCH_SIZE = 5;
    for (let start = 0; start < chunkEntries.length; start += EMBED_BATCH_SIZE) {
      const batch = chunkEntries.slice(start, start + EMBED_BATCH_SIZE);
      await Promise.all(
        batch.map(async (entry, offset) => {
          const chunkIndex = start + offset;
          const [chunk] = await db
            .insert(contractChunksTable)
            .values({
              contractId,
              content: entry.text,
              chunkIndex,
              metadata: {
                chunkSize: entry.text.length,
                pageNumber: entry.pageNumber,
              },
            })
            .returning();

          const embedResult = await embeddingService.embedWithMetadata(entry.text);

          if (caps.contractEmbeddingsVector) {
            await db.insert(contractEmbeddingsTable).values({
              chunkId: chunk.id,
              embedding: JSON.stringify(embedResult.vector),
              embeddingVector: embedResult.vector,
              model: embedResult.model,
            });
          } else {
            await db.insert(legacyContractEmbeddingsTable).values({
              chunkId: chunk.id,
              embedding: JSON.stringify(embedResult.vector),
              model: embedResult.model,
            });
          }
        })
      );
    }

    await db
      .update(contractsTable)
      .set({
        status: "ready",
        processedAt: new Date(),
      })
      .where(eq(contractsTable.id, contractId));

    cloudwatchService.recordDocumentProcessing({
      status: "success",
      fileBytes: content.length,
      storageProvider: config.STORAGE_PROVIDER,
    });
  } catch (error) {
    logger.error({ contractId, err: error }, "Process contract error");
    cloudwatchService.recordDocumentProcessing({
      status: "failure",
      storageProvider: config.STORAGE_PROVIDER,
    });
    await db
      .update(contractsTable)
      .set({ status: "error" })
      .where(eq(contractsTable.id, contractId));
  }
}

export default router;
