import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { db, usersTable, documentsTable, aiDraftsTable } from "@workspace/db";
import { eq, desc, and, sql } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { CreateDocumentBody, UpdateDocumentBody, ListDocumentsQueryParams } from "@workspace/api-zod";
import { DOCUMENT_TYPES, PLAN_LIMITS } from "../lib/document-templates";
import { aiService } from "../lib/ai";
import { logger } from "../lib/logger";
import { userAiQuotaGuard } from "../lib/security";

const router = Router();

async function resolveAuthenticatedUser(req: Request, res: Response) {
  const clerkUserId = (req as any).clerkUserId as string | undefined;
  if (!clerkUserId) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  const user = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkId, clerkUserId))
    .limit(1);

  if (!user.length) {
    res.status(401).json({ error: "User not found" });
    return null;
  }

  return user[0];
}

function serializeDocument(d: typeof documentsTable.$inferSelect) {
  return {
    id: d.id,
    userId: d.userId,
    title: d.title,
    type: d.type,
    status: d.status,
    content: d.content,
    metadata: d.metadata,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

router.get("/document-types", async (_req, res): Promise<void> => {
  res.json(DOCUMENT_TYPES);
});

router.get("/documents/dashboard-stats", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const allDocs = await db.select().from(documentsTable).where(eq(documentsTable.userId, user.id));

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const docsThisMonth = allDocs.filter(d => new Date(d.createdAt) >= startOfMonth);

  const byType: Record<string, number> = {};
  for (const doc of allDocs) {
    byType[doc.type] = (byType[doc.type] || 0) + 1;
  }

  const planInfo = PLAN_LIMITS[user.plan] || PLAN_LIMITS.free;

  res.json({
    totalDocuments: allDocs.length,
    documentsThisMonth: docsThisMonth.length,
    documentsByType: Object.entries(byType).map(([type, count]) => ({ type, count })),
    planLimits: {
      plan: user.plan,
      limit: planInfo.documentsPerMonth,
      used: docsThisMonth.length,
    },
  });
});

router.get("/documents/recent", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const docs = await db.select().from(documentsTable)
    .where(eq(documentsTable.userId, user.id))
    .orderBy(desc(documentsTable.createdAt))
    .limit(5);

  res.json(docs.map(serializeDocument));
});

router.get("/documents", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const queryParsed = ListDocumentsQueryParams.safeParse(req.query);
  const filters: any[] = [eq(documentsTable.userId, user.id)];

  if (queryParsed.success) {
    if (queryParsed.data.type) {
      filters.push(eq(documentsTable.type, queryParsed.data.type));
    }
    if (queryParsed.data.status) {
      filters.push(eq(documentsTable.status, queryParsed.data.status));
    }
  }

  const docs = await db.select().from(documentsTable)
    .where(and(...filters))
    .orderBy(desc(documentsTable.createdAt));

  res.json(docs.map(serializeDocument));
});

router.post("/documents", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const quota = userAiQuotaGuard.checkAndConsume(user.clerkId);
  if (!quota.allowed) {
    res.status(429).json({
      error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
    });
    return;
  }

  const parsed = CreateDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { title, type, answers } = parsed.data;

  const planInfo = PLAN_LIMITS[user.plan] || PLAN_LIMITS.free;
  if (!planInfo.documentTypes.includes(type)) {
    res.status(403).json({ error: "This document type requires a higher plan" });
    return;
  }

  if (planInfo.documentsPerMonth !== null) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const countResult = await db.select({ count: sql<number>`count(*)::int` })
      .from(documentsTable)
      .where(and(
        eq(documentsTable.userId, user.id),
        sql`${documentsTable.createdAt} >= ${startOfMonth}`
      ));
    const usedThisMonth = Number(countResult[0]?.count ?? 0);
    if (usedThisMonth >= planInfo.documentsPerMonth) {
      res.status(403).json({ error: "Monthly document limit reached. Please upgrade your plan." });
      return;
    }
  }

  // Convert answers to a readable string for the prompt
  const answersText = Object.entries(answers || {})
    .map(([k, v]) => `- ${k.replace(/_/g, " ")}: ${v}`)
    .join("\n");

  const prompt = `Generate a comprehensive, legally sound ${type.replace(/_/g, " ")}. 
The document must strictly follow a structured Markdown format containing these exact sections where applicable:
# [Document Title]
## Parties
## Effective Date
## Definitions
## Obligations & Clauses
## Termination
## Dispute Resolution
## Governing Law
## Signatures

Use professional Indian legal terminology.

User Requirements:
${answersText}`;

  // Call the AI Service
  let content = "";
  try {
    const draftResult = await aiService.generateDraft(prompt, "You are an expert Indian corporate lawyer and contract drafter.");
    content = draftResult.content;
  } catch (err: any) {
    logger.error({ err: err?.message || err, userId: user.id }, "AI document generation failed");
    res.status(500).json({ error: "Failed to generate document via AI." });
    return;
  }

  const doc = await db.insert(documentsTable).values({
    userId: user.id,
    title,
    type,
    status: "completed",
    content,
    metadata: JSON.stringify(answers),
  }).returning();

  res.status(201).json(serializeDocument(doc[0]));
});

router.get("/documents/:id", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const doc = await db.select().from(documentsTable)
    .where(and(eq(documentsTable.id, id), eq(documentsTable.userId, user.id)))
    .limit(1);

  if (!doc.length) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  res.json(serializeDocument(doc[0]));
});

router.patch("/documents/:id", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const parsed = UpdateDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updated = await db.update(documentsTable)
    .set(parsed.data)
    .where(and(eq(documentsTable.id, id), eq(documentsTable.userId, user.id)))
    .returning();

  if (!updated.length) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  res.json(serializeDocument(updated[0]));
});

router.delete("/documents/:id", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const deleted = await db
    .delete(documentsTable)
    .where(and(eq(documentsTable.id, id), eq(documentsTable.userId, user.id)))
    .returning({ id: documentsTable.id });

  if (!deleted.length) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  res.status(204).send();
});

router.get("/documents/:id/download", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const doc = await db.select().from(documentsTable)
    .where(and(eq(documentsTable.id, id), eq(documentsTable.userId, user.id)))
    .limit(1);

  if (!doc.length) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const d = doc[0];
  res.json({
    id: d.id,
    title: d.title,
    content: d.content || "",
  });
});

const AiDraftBodySchema = z.object({
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters").max(5000),
  documentId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional(),
  context: z.string().max(10000).optional(),
});

// AI Draft generation
router.post("/documents/ai-draft", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const quota = userAiQuotaGuard.checkAndConsume(user.clerkId);
  if (!quota.allowed) {
    res.status(429).json({
      error: `Hourly AI query limit reached. Please try again in ${quota.retryAfterSeconds}s.`,
    });
    return;
  }

  const parsed = AiDraftBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid prompt payload" });
    return;
  }

  const { prompt, documentId, context } = parsed.data;

  try {
    const parsedDocId =
      typeof documentId === "number"
        ? documentId
        : typeof documentId === "string"
          ? Number.parseInt(documentId, 10)
          : null;

    if (parsedDocId !== null) {
      const ownedDoc = await db
        .select({ id: documentsTable.id })
        .from(documentsTable)
        .where(and(eq(documentsTable.id, parsedDocId), eq(documentsTable.userId, user.id)))
        .limit(1);
      if (!ownedDoc.length) {
        res.status(404).json({ error: "Referenced document not found" });
        return;
      }
    }

    const result = await aiService.generateDraft(prompt, context);

    const [draft] = await db.insert(aiDraftsTable).values({
      userId: user.id,
      documentId: parsedDocId,
      prompt,
      generatedContent: result.content,
      model: aiService.getActiveModelName(),
      tokensUsed: result.tokensUsed,
    }).returning();

    res.status(201).json({
      id: draft.id,
      content: result.content,
      tokensUsed: result.tokensUsed,
    });
  } catch (error: any) {
    logger.error({ err: error?.message || error, userId: user.id }, "AI draft generation error");
    res.status(500).json({ error: "Failed to generate AI draft" });
  }
});

// Get AI drafts for user
router.get("/ai-drafts", requireAuth, async (req, res): Promise<void> => {
  const user = await resolveAuthenticatedUser(req, res);
  if (!user) return;

  const drafts = await db.select()
    .from(aiDraftsTable)
    .where(eq(aiDraftsTable.userId, user.id))
    .orderBy(desc(aiDraftsTable.createdAt))
    .limit(20);

  res.json(drafts);
});

export default router;
