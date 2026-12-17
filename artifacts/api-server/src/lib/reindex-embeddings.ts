import { db, legalChunksTable } from "@workspace/db";
import { eq, ne, or, isNull } from "drizzle-orm";
import { embeddingService } from "./ai/embeddings";
import { logger } from "./logger";
import { getSchemaCapabilities } from "./schemaCapabilities";
import { legacyLegalChunksTable } from "./legacyTables";

export interface ReindexSummary {
  scanned: number;
  updated: number;
  skipped: number;
  targetModel: string;
  targetVersion: string;
}

/**
 * Controlled re-indexing utility that updates only chunks whose embeddingModel
 * or embeddingVersion differs from the currently active EmbeddingService config.
 */
export async function reindexStaleLegalEmbeddings(batchSize = 25): Promise<ReindexSummary> {
  const active = embeddingService.getActiveMetadata();
  const caps = await getSchemaCapabilities();

  const staleChunks = caps.legalChunksEmbeddingMeta
    ? await db
        .select({
          id: legalChunksTable.id,
          content: legalChunksTable.content,
          metadata: legalChunksTable.metadata,
        })
        .from(legalChunksTable)
        .where(
          or(
            isNull(legalChunksTable.embeddingModel),
            ne(legalChunksTable.embeddingModel, active.model),
            isNull(legalChunksTable.embeddingVersion),
            ne(legalChunksTable.embeddingVersion, active.version)
          )
        )
    : (
        await db
          .select({
            id: legalChunksTable.id,
            content: legalChunksTable.content,
            metadata: legalChunksTable.metadata,
          })
          .from(legalChunksTable)
      ).filter((row) => {
        const meta = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, any>;
        return meta.embeddingModel !== active.model || meta.embeddingVersion !== active.version;
      });

  let updated = 0;
  for (let i = 0; i < staleChunks.length; i += batchSize) {
    const batch = staleChunks.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (row) => {
        const meta = (row.metadata || {}) as Record<string, any>;
        const input = meta.contextHeader ? `[${meta.contextHeader}]\n${row.content}` : row.content;
        const result = await embeddingService.embedWithMetadata(input);

        if (caps.legalChunksEmbeddingMeta) {
          await db
            .update(legalChunksTable)
            .set({
              embedding: result.vector,
              metadata: {
                ...meta,
                embeddingModel: result.model,
                embeddingVersion: result.version,
              },
              embeddingModel: result.model,
              embeddingVersion: result.version,
            })
            .where(eq(legalChunksTable.id, row.id));
        } else {
          await db
            .update(legacyLegalChunksTable)
            .set({
              embedding: result.vector,
              metadata: {
                ...meta,
                embeddingModel: result.model,
                embeddingVersion: result.version,
              },
            })
            .where(eq(legacyLegalChunksTable.id, row.id));
        }
        updated += 1;
      })
    );
    logger.info({ updated, total: staleChunks.length }, "Re-indexed batch of stale legal chunks");
  }

  return {
    scanned: staleChunks.length,
    updated,
    skipped: 0,
    targetModel: active.model,
    targetVersion: active.version,
  };
}

if (process.env.RUN_DIRECT === "true") {
  reindexStaleLegalEmbeddings()
    .then((summary) => {
      console.log("Reindex complete:", JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error("Reindex failed:", err);
      process.exitCode = 1;
    });
}
