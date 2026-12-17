import crypto from "crypto";
import { db, legalDocumentsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

export class Deduplicator {
  private static memoryStore = new Map<string, string>();

  public generateChecksum(content: string | Buffer): string {
    return crypto.createHash("sha256").update(content).digest("hex");
  }

  public registerMemoryChecksum(checksum: string, documentId: string): void {
    Deduplicator.memoryStore.set(checksum, documentId);
  }

  /**
   * Checks if a document with the exact checksum already exists.
   * Checks both PostgreSQL and in-memory cache.
   */
  public async checkExists(checksum: string): Promise<string | null> {
    try {
      const existing = await db
        .select({ id: legalDocumentsTable.id })
        .from(legalDocumentsTable)
        .where(and(eq(legalDocumentsTable.checksum, checksum), eq(legalDocumentsTable.status, "active")))
        .limit(1);

      if (existing.length > 0) {
        return existing[0].id;
      }
    } catch {
      // Database connection unavailable or timed out; fall back to in-memory store
      if (Deduplicator.memoryStore.has(checksum)) {
        return Deduplicator.memoryStore.get(checksum)!;
      }
    }

    if (Deduplicator.memoryStore.has(checksum)) {
      return Deduplicator.memoryStore.get(checksum)!;
    }

    return null;
  }
}
