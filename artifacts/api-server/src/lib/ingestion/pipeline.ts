import { randomUUID } from "crypto";
import {
  db,
  legalDocumentsTable,
  legalChunksTable,
  citationsTable,
  ingestionJobsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { DocumentMetadata, IngestionJobResult, IngestionSource } from "./types";
import { documentDownloader } from "./downloader";
import { documentParser } from "./parser";
import { documentValidator } from "./validator";
import { Deduplicator } from "./deduplicator";
import { LegalChunker } from "./legalChunker";
import { Embedder } from "./embedder";
import { isDocumentPipelineEnabled, uploadDocumentToS3 } from "../documentPipeline";
import { logger } from "../logger";
import { getSchemaCapabilities } from "../schemaCapabilities";
import { legacyLegalChunksTable } from "../legacyTables";

export class IngestionPipeline {
  private deduplicator: Deduplicator;
  private chunker: LegalChunker;
  private embedder: Embedder;

  constructor() {
    this.deduplicator = new Deduplicator();
    this.chunker = new LegalChunker();
    this.embedder = new Embedder();
  }

  private async recordJobStart(jobId: string, metadata: DocumentMetadata): Promise<void> {
    try {
      const caps = await getSchemaCapabilities();
      if (!caps.ingestionJobsTable) return;
      await db.insert(ingestionJobsTable).values({
        id: jobId,
        title: metadata.title,
        documentType: metadata.documentType,
        sourceUrl: metadata.sourceUrl,
        status: "processing",
        retryCount: 0,
        totalChunks: 0,
        startedAt: new Date(),
      });
    } catch {
      // Resilient fallback if DB is unreachable
    }
  }

  private async recordJobFinish(
    jobId: string,
    startedAtMs: number,
    fields: {
      status: "completed" | "failed" | "skipped";
      documentId?: string;
      totalChunks?: number;
      retryCount?: number;
      errorReason?: string;
    }
  ): Promise<void> {
    try {
      const caps = await getSchemaCapabilities();
      if (!caps.ingestionJobsTable) return;
      await db
        .update(ingestionJobsTable)
        .set({
          status: fields.status,
          documentId: fields.documentId || null,
          totalChunks: fields.totalChunks ?? 0,
          retryCount: fields.retryCount ?? 0,
          durationMs: Date.now() - startedAtMs,
          errorReason: fields.errorReason || null,
          completedAt: new Date(),
        })
        .where(eq(ingestionJobsTable.id, jobId));
    } catch {
      // Resilient fallback if DB is unreachable
    }
  }

  private async runWithRetry<T>(
    operation: () => Promise<T>,
    maxRetries = 2,
    onRetry?: (attempt: number, error: unknown) => void
  ): Promise<{ result: T; retries: number }> {
    let retries = 0;
    while (true) {
      try {
        const result = await operation();
        return { result, retries };
      } catch (err) {
        if (retries >= maxRetries) {
          throw err;
        }
        retries += 1;
        onRetry?.(retries, err);
        await new Promise((resolve) => setTimeout(resolve, Math.min(2000, 300 * Math.pow(2, retries - 1))));
      }
    }
  }

  private async uploadRawToS3IfEnabled(
    activeSource: IngestionSource,
    metadata: DocumentMetadata,
    documentId: string
  ): Promise<string | undefined> {
    if (!isDocumentPipelineEnabled()) return undefined;
    try {
      const buffer =
        activeSource.buffer ??
        Buffer.from(activeSource.text || "", "utf-8");
      const ext = activeSource.format === "pdf" ? "pdf" : "txt";
      const mimeType = ext === "pdf" ? "application/pdf" : "text/plain";
      const uploaded = await uploadDocumentToS3({
        userId: 0,
        fileName: `${documentId}.${ext}`,
        fileBuffer: buffer,
        mimeType,
        folder: "legal-sources",
      });
      return uploaded?.key;
    } catch (err: any) {
      logger.warn({ documentId, err: err?.message }, "S3 raw legal source upload failed; continuing without storageKey");
      return undefined;
    }
  }

  /**
   * Complete, multi-stage idempotent legal document ingestion pipeline:
   * 1. Download source if URL given without content
   * 2. Parse format (PDF, HTML, TXT)
   * 3. Validate metadata & text structure
   * 4. Compute SHA256 checksum & check deduplication
   * 5. Optional S3 raw source upload + Document record creation
   * 6. Legal-aware chunking preserving hierarchy & subsections
   * 7. Generate vector embeddings (with hash+model cache skip)
   * 8. Store document & chunks in pgvector PostgreSQL
   * 9. Generate citations for sections and chapters
   */
  public async processDocument(
    source: IngestionSource,
    metadata: DocumentMetadata
  ): Promise<IngestionJobResult> {
    const jobId = `job_${randomUUID()}`;
    const startedAtMs = Date.now();
    let retryCount = 0;
    logger.info({ jobId, title: metadata.title, format: source.format }, "Starting legal ingestion job");
    await this.recordJobStart(jobId, metadata);

    try {
      // Step 1: Download if only URL is supplied (with transient retries)
      let activeSource = source;
      if (source.url && !source.text && !source.buffer) {
        logger.info({ jobId, url: source.url }, "Fetching document content from URL");
        const downloaded = await this.runWithRetry(
          () => documentDownloader.download(source.url!),
          2,
          (attempt, err: any) => {
            retryCount += 1;
            logger.warn({ jobId, attempt, err: err?.message }, "Retrying legal source download");
          }
        );
        activeSource = downloaded.result.source;
      }

      // Step 2: Parse source format into clean text
      logger.info({ jobId, format: activeSource.format }, "Parsing document");
      const parsed = await documentParser.parse(activeSource);
      const rawText = parsed.text;

      // Step 3: Validate metadata and legal text content
      const validation = documentValidator.validate(rawText, metadata);
      if (!validation.isValid) {
        const errorMsg = `Document validation failed: ${validation.errors.join("; ")}`;
        logger.warn({ jobId, errors: validation.errors }, errorMsg);
        await this.recordJobFinish(jobId, startedAtMs, {
          status: "failed",
          retryCount,
          errorReason: errorMsg,
        });
        return {
          jobId,
          documentId: "",
          status: "FAILED",
          totalChunks: 0,
          errorReason: errorMsg,
        };
      }

      const cleanText = validation.sanitizedText!;
      const validMetadata = validation.sanitizedMetadata!;

      // Step 4: Compute SHA256 Checksum & Deduplicate
      const checksum = this.deduplicator.generateChecksum(cleanText);
      const existingDocId = await this.deduplicator.checkExists(checksum);

      if (existingDocId) {
        logger.info({ jobId, existingDocId, checksum }, "Document already ingested. Skipping duplicate.");
        const skipReason = "Document with identical SHA-256 checksum already exists in vector database.";
        await this.recordJobFinish(jobId, startedAtMs, {
          status: "skipped",
          documentId: existingDocId,
          retryCount,
          errorReason: skipReason,
        });
        return {
          jobId,
          documentId: existingDocId,
          status: "SKIPPED",
          totalChunks: 0,
          errorReason: skipReason,
        };
      }

      // Step 5: Upload raw source to S3 if configured & create Document record
      const documentId = `doc_${randomUUID()}`;
      this.deduplicator.registerMemoryChecksum(checksum, documentId);
      const storageKey = await this.uploadRawToS3IfEnabled(activeSource, validMetadata, documentId);

      const caps = await getSchemaCapabilities();

      await db.insert(legalDocumentsTable).values({
        id: documentId,
        title: validMetadata.title,
        documentType: validMetadata.documentType,
        sourceUrl: validMetadata.sourceUrl || activeSource.url,
        sourceName: validMetadata.sourceName,
        jurisdiction: validMetadata.jurisdiction,
        court: validMetadata.court,
        legislation: validMetadata.legislation,
        actName: validMetadata.actName,
        version: validMetadata.version,
        publicationDate: validMetadata.publicationDate,
        effectiveDate: validMetadata.effectiveDate,
        checksum,
        storageKey,
        language: validMetadata.language || "en",
        status: "processing",
      });

      // Step 6: Legal-Aware Chunking
      logger.info({ jobId, documentId }, "Performing legal-aware chunking");
      const chunks = this.chunker.chunkDocument(cleanText, validMetadata.documentType, {
        context: {
          actName: validMetadata.actName || validMetadata.title,
          title: validMetadata.title,
          jurisdiction: validMetadata.jurisdiction,
          sourceUrl: validMetadata.sourceUrl || activeSource.url,
        },
      });
      if (chunks.length === 0) {
        throw new Error("Legal chunker generated 0 chunks from the document.");
      }

      // Step 7: Embed chunks in batches with concurrency & hash+model skip
      logger.info({ jobId, chunkCount: chunks.length }, "Generating vector embeddings for chunks");
      const embeddedRun = await this.runWithRetry(
        () =>
          this.embedder.embedChunks(chunks, (done, total) => {
            logger.debug({ jobId, done, total }, "Embedding generation progress");
          }),
        1,
        (attempt, err: any) => {
          retryCount += 1;
          logger.warn({ jobId, attempt, err: err?.message }, "Retrying chunk embedding batch");
        }
      );
      const embeddedChunks = embeddedRun.result;

      // Step 8: Index Chunks into pgvector table
      const baseChunkRecords = embeddedChunks.map((c) => ({
        id: `chunk_${randomUUID()}`,
        documentId,
        parentSection: c.metadata.parentSection,
        chapter: c.metadata.chapter,
        sectionNumber: c.metadata.sectionNumber,
        subsection: c.metadata.subsection,
        heading: c.metadata.heading,
        content: c.content,
        normalizedContent: c.normalizedContent,
        tokenCount: c.tokenCount,
        contentHash: c.contentHash,
        embedding: c.embedding!,
        metadata: {
          ...(c.metadata.customData || {}),
          embeddingModel: c.embeddingModel,
          embeddingVersion: c.embeddingVersion,
        },
      }));

      try {
        if (caps.legalChunksEmbeddingMeta) {
          const fullChunkRecords = baseChunkRecords.map((rec, idx) => ({
            ...rec,
            embeddingModel: embeddedChunks[idx].embeddingModel,
            embeddingVersion: embeddedChunks[idx].embeddingVersion,
          }));
          await db.insert(legalChunksTable).values(fullChunkRecords);
        } else {
          await db.insert(legacyLegalChunksTable).values(baseChunkRecords);
        }
      } catch (chunkInsertErr) {
        await db
          .update(legalDocumentsTable)
          .set({ status: "failed" })
          .where(eq(legalDocumentsTable.id, documentId))
          .catch(() => {});
        throw chunkInsertErr;
      }

      // Step 9: Seed Citations table for sections & provisions
      const citationRecords = baseChunkRecords
        .filter((c) => c.sectionNumber || c.heading)
        .map((c) => ({
          id: `cite_${randomUUID()}`,
          documentId,
          chunkId: c.id,
          citationText: c.sectionNumber
            ? `${validMetadata.title}, Section ${c.sectionNumber}${c.subsection ? c.subsection : ""}${c.heading ? ` (${c.heading})` : ""}`
            : `${validMetadata.title}, ${c.heading}`,
          sourceUrl: validMetadata.sourceUrl || activeSource.url,
        }));

      if (citationRecords.length > 0) {
        await db.insert(citationsTable).values(citationRecords);
      }

      // Step 10: Mark document status as active
      await db
        .update(legalDocumentsTable)
        .set({ status: "active" })
        .where(eq(legalDocumentsTable.id, documentId));

      await this.recordJobFinish(jobId, startedAtMs, {
        status: "completed",
        documentId,
        totalChunks: embeddedChunks.length,
        retryCount,
      });

      logger.info(
        { jobId, documentId, chunksCount: baseChunkRecords.length, retryCount },
        "Document ingestion completed successfully"
      );

      return {
        jobId,
        documentId,
        status: "COMPLETED",
        totalChunks: embeddedChunks.length,
      };
    } catch (error: any) {
      logger.error({ jobId, err: error }, "Ingestion pipeline failure");
      await this.recordJobFinish(jobId, startedAtMs, {
        status: "failed",
        retryCount,
        errorReason: error.message || "Unknown error during ingestion.",
      });
      return {
        jobId,
        documentId: "",
        status: "FAILED",
        totalChunks: 0,
        errorReason: error.message || "Unknown error during ingestion.",
      };
    }
  }
}

export const ingestionPipeline = new IngestionPipeline();
