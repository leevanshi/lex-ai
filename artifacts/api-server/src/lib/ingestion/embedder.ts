import { db, legalChunksTable } from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import { embeddingService } from "../ai/embeddings";
import { LegalChunk } from "./types";
import { logger } from "../logger";
import { getSchemaCapabilities } from "../schemaCapabilities";

interface CachedEmbedding {
  vector: number[];
  model: string;
  version: string;
}

export class Embedder {
  private concurrencyLimit = 5;
  private static memoryCache = new Map<string, CachedEmbedding>();

  private buildEmbeddingInput(chunk: LegalChunk): string {
    const contextHeader = chunk.metadata.customData?.contextHeader;
    return contextHeader ? `[${contextHeader}]\n${chunk.content}` : chunk.content;
  }

  private cacheKey(contentHash: string, model: string, version: string): string {
    return `${contentHash}:${model}:${version}`;
  }

  private async loadExistingEmbeddings(
    chunks: LegalChunk[],
    model: string,
    version: string
  ): Promise<Map<string, CachedEmbedding>> {
    const existing = new Map<string, CachedEmbedding>();

    for (const chunk of chunks) {
      const cached = Embedder.memoryCache.get(this.cacheKey(chunk.contentHash, model, version));
      if (cached) {
        existing.set(chunk.contentHash, cached);
      }
    }

    const missingHashes = chunks
      .map((c) => c.contentHash)
      .filter((hash) => !existing.has(hash));

    if (missingHashes.length === 0) return existing;

    try {
      const caps = await getSchemaCapabilities();
      if (caps.legalChunksEmbeddingMeta) {
        const rows = await db
          .select({
            contentHash: legalChunksTable.contentHash,
            embedding: legalChunksTable.embedding,
            embeddingModel: legalChunksTable.embeddingModel,
            embeddingVersion: legalChunksTable.embeddingVersion,
          })
          .from(legalChunksTable)
          .where(
            and(
              inArray(legalChunksTable.contentHash, missingHashes),
              eq(legalChunksTable.embeddingModel, model),
              eq(legalChunksTable.embeddingVersion, version)
            )
          );

        for (const row of rows) {
          if (row.contentHash && Array.isArray(row.embedding)) {
            const entry: CachedEmbedding = {
              vector: row.embedding,
              model: row.embeddingModel || model,
              version: row.embeddingVersion || version,
            };
            existing.set(row.contentHash, entry);
            Embedder.memoryCache.set(this.cacheKey(row.contentHash, entry.model, entry.version), entry);
          }
        }
      } else {
        const rows = await db
          .select({
            contentHash: legalChunksTable.contentHash,
            embedding: legalChunksTable.embedding,
            metadata: legalChunksTable.metadata,
          })
          .from(legalChunksTable)
          .where(inArray(legalChunksTable.contentHash, missingHashes));

        for (const row of rows) {
          const meta = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, any>;
          if (
            row.contentHash &&
            Array.isArray(row.embedding) &&
            meta.embeddingModel === model &&
            meta.embeddingVersion === version
          ) {
            const entry: CachedEmbedding = {
              vector: row.embedding,
              model,
              version,
            };
            existing.set(row.contentHash, entry);
            Embedder.memoryCache.set(this.cacheKey(row.contentHash, entry.model, entry.version), entry);
          }
        }
      }
    } catch {
      // DB unreachable; rely on memory cache and compute embeddings normally
    }

    return existing;
  }

  public async embedChunks(
    chunks: LegalChunk[],
    onProgress?: (embeddedCount: number, total: number) => void
  ): Promise<LegalChunk[]> {
    const activeMeta = embeddingService.getActiveMetadata();
    const existingByHash = await this.loadExistingEmbeddings(
      chunks,
      activeMeta.model,
      activeMeta.version
    );

    const embeddedChunks: LegalChunk[] = [];
    let currentIndex = 0;
    let skippedCount = 0;

    while (currentIndex < chunks.length) {
      const batch = chunks.slice(currentIndex, currentIndex + this.concurrencyLimit);

      const promises = batch.map(async (chunk) => {
        const cached = existingByHash.get(chunk.contentHash);
        if (cached) {
          skippedCount += 1;
          return {
            ...chunk,
            embedding: cached.vector,
            embeddingModel: cached.model,
            embeddingVersion: cached.version,
          };
        }

        try {
          const res = await embeddingService.embedWithMetadata(this.buildEmbeddingInput(chunk));
          Embedder.memoryCache.set(
            this.cacheKey(chunk.contentHash, res.model, res.version),
            { vector: res.vector, model: res.model, version: res.version }
          );
          return {
            ...chunk,
            embedding: res.vector,
            embeddingModel: res.model,
            embeddingVersion: res.version,
          };
        } catch (error) {
          logger.error({ err: error, contentHash: chunk.contentHash }, "Failed to embed chunk");
          throw error;
        }
      });

      const results = await Promise.all(promises);
      embeddedChunks.push(...results);

      currentIndex += this.concurrencyLimit;
      if (onProgress) {
        onProgress(Math.min(currentIndex, chunks.length), chunks.length);
      }
    }

    if (skippedCount > 0) {
      logger.info({ skippedCount, total: chunks.length }, "Reused cached embeddings for unchanged chunks");
    }

    return embeddedChunks;
  }
}
