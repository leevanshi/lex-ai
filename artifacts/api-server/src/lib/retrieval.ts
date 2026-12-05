import { db } from "@workspace/db";
import {
  legalChunksTable,
  legalDocumentsTable,
  contractChunksTable,
  contractEmbeddingsTable,
} from "@workspace/db/schema";
import { cosineDistance, desc, sql, eq, and, gt, gte, ilike, isNotNull } from "drizzle-orm";
import { embeddingService } from "./ai/embeddings";
import { config } from "./config";
import { logger } from "./logger";
import { fuseHybridCandidates, type HybridCandidateRow } from "./hybridFusion";
import type { RetrievedLegalSource } from "./legalTypes";

export { fuseHybridCandidates, type HybridCandidateRow };

export interface RetrievalFilters {
  documentType?: string;
  jurisdiction?: string;
  court?: string;
  actName?: string;
  sectionNumber?: string;
  effectiveAfter?: Date;
  version?: string;
  minScore?: number;
  limit?: number;
  vectorWeight?: number;
  keywordWeight?: number;
}

export class LegalRetrievalSystem {
  private buildConditions(filters: RetrievalFilters) {
    const conditions = [eq(legalDocumentsTable.status, "active")];

    if (filters.jurisdiction) {
      conditions.push(eq(legalDocumentsTable.jurisdiction, filters.jurisdiction));
    }
    if (filters.documentType) {
      conditions.push(eq(legalDocumentsTable.documentType, filters.documentType));
    }
    if (filters.court) {
      conditions.push(ilike(legalDocumentsTable.court, `%${filters.court}%`));
    }
    if (filters.actName) {
      conditions.push(ilike(legalDocumentsTable.actName, `%${filters.actName}%`));
    }
    if (filters.sectionNumber) {
      conditions.push(eq(legalChunksTable.sectionNumber, filters.sectionNumber));
    }
    if (filters.version) {
      conditions.push(eq(legalDocumentsTable.version, filters.version));
    }
    if (filters.effectiveAfter) {
      conditions.push(gte(legalDocumentsTable.effectiveDate, filters.effectiveAfter));
    }

    return conditions;
  }

  /**
   * Performs true hybrid search combining pgvector cosine similarity and Postgres
   * full-text search (to_tsvector / ts_rank_cd) using Reciprocal Rank Fusion.
   */
  public async retrieveRelevantSources(
    question: string,
    filters: RetrievalFilters = {}
  ): Promise<RetrievedLegalSource[]> {
    const limit = filters.limit ?? config.RETRIEVAL_TOP_K;
    const minScore = filters.minScore ?? config.RETRIEVAL_MIN_SIMILARITY;
    const vectorWeight = filters.vectorWeight ?? config.RETRIEVAL_VECTOR_WEIGHT;
    const keywordWeight = filters.keywordWeight ?? config.RETRIEVAL_KEYWORD_WEIGHT;
    const candidateLimit = Math.max(limit * 3, 15);

    const baseConditions = this.buildConditions(filters);

    // 1. Generate embedding for semantic search
    const queryEmbedding = await embeddingService.generateEmbedding(question);
    const similarityExpr = sql<number>`1 - (${cosineDistance(legalChunksTable.embedding, queryEmbedding)})`;

    const vectorPromise = db
      .select({
        chunkId: legalChunksTable.id,
        documentId: legalDocumentsTable.id,
        title: legalDocumentsTable.title,
        documentType: legalDocumentsTable.documentType,
        jurisdiction: legalDocumentsTable.jurisdiction,
        court: legalDocumentsTable.court,
        actName: legalDocumentsTable.actName,
        sectionNumber: legalChunksTable.sectionNumber,
        subsection: legalChunksTable.subsection,
        chapter: legalChunksTable.chapter,
        heading: legalChunksTable.heading,
        sourceUrl: legalDocumentsTable.sourceUrl,
        effectiveDate: legalDocumentsTable.effectiveDate,
        version: legalDocumentsTable.version,
        language: legalDocumentsTable.language,
        content: legalChunksTable.content,
        metadata: legalChunksTable.metadata,
        vectorScore: similarityExpr,
      })
      .from(legalChunksTable)
      .innerJoin(legalDocumentsTable, eq(legalChunksTable.documentId, legalDocumentsTable.id))
      .where(and(...baseConditions, gt(similarityExpr, minScore)))
      .orderBy(desc(similarityExpr))
      .limit(candidateLimit);

    // 2. Postgres Full-Text Search (BM25-style ts_rank_cd over English tsvector)
    const tsQueryExpr = sql`websearch_to_tsquery('english', ${question})`;
    const tsVectorExpr = sql`to_tsvector('english', ${legalChunksTable.content})`;
    const tsRankExpr = sql<number>`ts_rank_cd(${tsVectorExpr}, ${tsQueryExpr})`;

    const ftsPromise = db
      .select({
        chunkId: legalChunksTable.id,
        documentId: legalDocumentsTable.id,
        title: legalDocumentsTable.title,
        documentType: legalDocumentsTable.documentType,
        jurisdiction: legalDocumentsTable.jurisdiction,
        court: legalDocumentsTable.court,
        actName: legalDocumentsTable.actName,
        sectionNumber: legalChunksTable.sectionNumber,
        subsection: legalChunksTable.subsection,
        chapter: legalChunksTable.chapter,
        heading: legalChunksTable.heading,
        sourceUrl: legalDocumentsTable.sourceUrl,
        effectiveDate: legalDocumentsTable.effectiveDate,
        version: legalDocumentsTable.version,
        language: legalDocumentsTable.language,
        content: legalChunksTable.content,
        metadata: legalChunksTable.metadata,
        keywordScore: tsRankExpr,
      })
      .from(legalChunksTable)
      .innerJoin(legalDocumentsTable, eq(legalChunksTable.documentId, legalDocumentsTable.id))
      .where(and(...baseConditions, sql`${tsVectorExpr} @@ ${tsQueryExpr}`))
      .orderBy(desc(tsRankExpr))
      .limit(candidateLimit)
      .catch((err) => {
        logger.warn({ err: err?.message }, "Postgres FTS query failed; proceeding with vector-only candidates");
        return [] as HybridCandidateRow[];
      });

    const [vectorRows, ftsRows] = await Promise.all([vectorPromise, ftsPromise]);

    return fuseHybridCandidates(vectorRows, ftsRows, {
      limit,
      vectorWeight,
      keywordWeight,
      minScore,
    });
  }
}

export const retrievalSystem = new LegalRetrievalSystem();

function cosineSimilarityFallback(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Retrieves the most relevant chunks for a specific uploaded contract using pgvector cosineDistance,
 * with automatic fallback to JSON-stored embeddings for legacy contract rows.
 */
export async function retrieveRelevantContractChunks(
  contractId: number,
  question: string,
  limit = 5
): Promise<Array<{ content: string; metadata?: any; score?: number }>> {
  const queryEmbedding = await embeddingService.generateEmbedding(question);
  const similarityExpr = sql<number>`1 - (${cosineDistance(contractEmbeddingsTable.embeddingVector, queryEmbedding)})`;

  const vectorResults = await db
    .select({
      content: contractChunksTable.content,
      metadata: contractChunksTable.metadata,
      chunkIndex: contractChunksTable.chunkIndex,
      score: similarityExpr,
    })
    .from(contractEmbeddingsTable)
    .innerJoin(contractChunksTable, eq(contractEmbeddingsTable.chunkId, contractChunksTable.id))
    .where(
      and(
        eq(contractChunksTable.contractId, contractId),
        isNotNull(contractEmbeddingsTable.embeddingVector)
      )
    )
    .orderBy(desc(similarityExpr))
    .limit(limit);

  if (vectorResults.length > 0) {
    return vectorResults.map((r) => ({
      content: r.content,
      metadata: { ...(typeof r.metadata === "object" && r.metadata ? r.metadata : {}), chunkIndex: r.chunkIndex },
      score: r.score,
    }));
  }

  // Fallback for legacy contract embeddings stored only in text JSON column
  const legacyRows = await db
    .select({
      content: contractChunksTable.content,
      metadata: contractChunksTable.metadata,
      chunkIndex: contractChunksTable.chunkIndex,
      embeddingJson: contractEmbeddingsTable.embedding,
    })
    .from(contractEmbeddingsTable)
    .innerJoin(contractChunksTable, eq(contractEmbeddingsTable.chunkId, contractChunksTable.id))
    .where(eq(contractChunksTable.contractId, contractId));

  const scored = legacyRows
    .map((row) => {
      let parsedVec: number[] = [];
      try {
        parsedVec = JSON.parse(row.embeddingJson);
      } catch {
        parsedVec = [];
      }
      const score = cosineSimilarityFallback(queryEmbedding, parsedVec);
      return {
        content: row.content,
        metadata: { ...(typeof row.metadata === "object" && row.metadata ? row.metadata : {}), chunkIndex: row.chunkIndex },
        score,
      };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, limit);

  return scored;
}
