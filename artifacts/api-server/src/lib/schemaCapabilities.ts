import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

export interface SchemaCapabilities {
  contractsStorageKey: boolean;
  contractEmbeddingsVector: boolean;
  legalChunksEmbeddingMeta: boolean;
  ingestionJobsTable: boolean;
}

let cachedCapabilities: SchemaCapabilities | null = null;
let pendingProbe: Promise<SchemaCapabilities> | null = null;

/**
 * Inspects actual PostgreSQL schema metadata once per process so queries work
 * reliably against databases that predate optional migration columns/tables.
 */
export async function getSchemaCapabilities(): Promise<SchemaCapabilities> {
  if (cachedCapabilities) {
    return cachedCapabilities;
  }
  if (pendingProbe) {
    return pendingProbe;
  }

  pendingProbe = (async () => {
    try {
      const colResult = await db.execute(sql`
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND (
            (table_name = 'contracts' AND column_name = 'storage_key')
            OR (table_name = 'contract_embeddings' AND column_name = 'embedding_vector')
            OR (table_name = 'legal_chunks' AND column_name IN ('embedding_model', 'embedding_version'))
          )
      `);

      const tblResult = await db.execute(sql`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'ingestion_jobs'
      `);

      const colRows = (colResult.rows ?? []) as Array<{ table_name: string; column_name: string }>;
      const tblRows = (tblResult.rows ?? []) as Array<{ table_name: string }>;

      const hasCol = (table: string, col: string) =>
        colRows.some((r) => r.table_name === table && r.column_name === col);

      const caps: SchemaCapabilities = {
        contractsStorageKey: hasCol("contracts", "storage_key"),
        contractEmbeddingsVector: hasCol("contract_embeddings", "embedding_vector"),
        legalChunksEmbeddingMeta:
          hasCol("legal_chunks", "embedding_model") &&
          hasCol("legal_chunks", "embedding_version"),
        ingestionJobsTable: tblRows.some((r) => r.table_name === "ingestion_jobs"),
      };

      cachedCapabilities = caps;
      logger.info({ capabilities: caps }, "Detected PostgreSQL schema capabilities");
      return caps;
    } catch (err: any) {
      logger.warn({ err: err?.message }, "Schema capability check failed; using conservative fallback");
      return {
        contractsStorageKey: false,
        contractEmbeddingsVector: false,
        legalChunksEmbeddingMeta: false,
        ingestionJobsTable: false,
      };
    } finally {
      pendingProbe = null;
    }
  })();

  return pendingProbe;
}
