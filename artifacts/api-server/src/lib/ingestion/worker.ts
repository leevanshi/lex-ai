import path from "path";
import type { DocumentMetadata, IngestionJobResult, IngestionSource } from "./types.ts";

export interface SqsRecord {
  messageId?: string;
  body: string;
}

export interface SqsEvent {
  Records?: SqsRecord[];
}

export interface DirectIngestionMessage {
  kind: "direct";
  messageId?: string;
  source: {
    url?: string;
    text?: string;
    format?: "pdf" | "html" | "txt";
    storageKey?: string;
  };
  metadata: DocumentMetadata;
}

export interface S3ObjectIngestionMessage {
  kind: "s3";
  messageId?: string;
  bucket: string;
  key: string;
  format: "pdf" | "html" | "txt";
  metadata: DocumentMetadata;
}

export type ParsedIngestionTask = DirectIngestionMessage | S3ObjectIngestionMessage;

export interface SqsBatchFailure {
  itemIdentifier: string;
}

export interface IngestionWorkerDeps {
  processDocument: (source: IngestionSource, metadata: DocumentMetadata) => Promise<IngestionJobResult>;
  downloadFromStorage: (storageKey: string) => Promise<Buffer>;
}

function inferFormatFromKey(key: string): "pdf" | "html" | "txt" {
  const ext = path.extname(key).toLowerCase();
  if (ext === ".pdf") return "pdf";
  if (ext === ".html" || ext === ".htm") return "html";
  return "txt";
}

function inferTitleFromKey(key: string): string {
  const base = path.basename(key, path.extname(key));
  return base.replace(/[-_]+/g, " ").trim() || "Ingested Legal Document";
}

/**
 * Parses SQS messages supporting both direct JSON ingestion payloads and
 * S3 ObjectCreated event notifications.
 */
export function parseSqsIngestionTasks(record: SqsRecord): ParsedIngestionTask[] {
  const payload = JSON.parse(record.body);

  // S3 Event Notification wrapped inside SQS body
  if (Array.isArray(payload?.Records)) {
    return payload.Records
      .filter((r: any) => Boolean(r?.s3?.object?.key))
      .map((r: any) => {
        const key = decodeURIComponent(String(r.s3.object.key).replace(/\+/g, " "));
        const bucket = String(r.s3.bucket?.name || "");
        return {
          kind: "s3",
          messageId: record.messageId,
          bucket,
          key,
          format: inferFormatFromKey(key),
          metadata: {
            title: inferTitleFromKey(key),
            documentType: key.includes("judgment") ? "judgment" : "act",
            jurisdiction: "India",
          },
        } satisfies S3ObjectIngestionMessage;
      });
  }

  // Direct ingestion payload queued for async worker processing
  if (payload?.metadata?.title && payload?.metadata?.documentType) {
    return [
      {
        kind: "direct",
        messageId: record.messageId,
        source: {
          url: payload.url,
          text: payload.text,
          format: payload.format || "txt",
          storageKey: payload.storageKey,
        },
        metadata: payload.metadata as DocumentMetadata,
      },
    ];
  }

  throw new Error("Unrecognized SQS ingestion payload shape");
}

/**
 * Processes an AWS Lambda SQS batch with partial-batch failure reporting
 * (`batchItemFailures`) so failed items are retried or moved to the DLQ.
 */
export async function processSqsBatch(
  event: SqsEvent,
  deps: IngestionWorkerDeps
): Promise<{
  processed: number;
  failed: number;
  results: IngestionJobResult[];
  batchItemFailures: SqsBatchFailure[];
}> {
  const records = event.Records || [];
  const results: IngestionJobResult[] = [];
  const batchItemFailures: SqsBatchFailure[] = [];

  for (const record of records) {
    try {
      const tasks = parseSqsIngestionTasks(record);
      for (const task of tasks) {
        let source: IngestionSource;
        if (task.kind === "s3") {
          const buffer = await deps.downloadFromStorage(task.key);
          source = { format: task.format, buffer };
        } else if (task.source.storageKey) {
          const buffer = await deps.downloadFromStorage(task.source.storageKey);
          source = { format: task.source.format || inferFormatFromKey(task.source.storageKey), buffer };
        } else {
          source = {
            format: task.source.format || "txt",
            url: task.source.url,
            text: task.source.text,
          };
        }

        const res = await deps.processDocument(source, task.metadata);
        results.push(res);
        if (res.status === "FAILED") {
          throw new Error(res.errorReason || "Ingestion job returned FAILED status");
        }
      }
    } catch {
      if (record.messageId) {
        batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }
  }

  return {
    processed: results.length,
    failed: batchItemFailures.length,
    results,
    batchItemFailures,
  };
}

/**
 * AWS Lambda SQS entrypoint (`dist/lib/ingestion/worker.mjs#handler`).
 */
export async function handler(event: SqsEvent) {
  const [{ ingestionPipeline }, { s3Service }, { logger }] = await Promise.all([
    import("./pipeline.ts"),
    import("../aws/s3Service.ts"),
    import("../logger.ts"),
  ]);

  const outcome = await processSqsBatch(event, {
    processDocument: (source, metadata) => ingestionPipeline.processDocument(source, metadata),
    downloadFromStorage: (key) => s3Service.downloadBuffer(key),
  });

  logger.info(
    {
      processed: outcome.processed,
      failed: outcome.failed,
    },
    "SQS ingestion worker batch completed"
  );

  return { batchItemFailures: outcome.batchItemFailures };
}
