import {
  GetDocumentTextDetectionCommand,
  StartDocumentTextDetectionCommand,
} from "@aws-sdk/client-textract";
import { config } from "./config";
import { createTextractClient } from "./aws/config";
import { s3Service } from "./aws/s3Service";
import { DocumentProcessor, type PageAwareExtraction } from "./documentProcessor";

const textractClient = createTextractClient();

export function isDocumentPipelineEnabled(): boolean {
  return s3Service.isEnabled();
}

function isTextractEnabled(): boolean {
  return (
    config.STORAGE_PROVIDER === "s3" &&
    s3Service.isEnabled() &&
    Boolean(config.AWS_ACCESS_KEY_ID) &&
    Boolean(config.AWS_SECRET_ACCESS_KEY)
  );
}

export async function uploadDocumentToS3({
  userId,
  fileName,
  fileBuffer,
  mimeType,
  folder = "contracts",
}: {
  userId: number;
  fileName: string;
  fileBuffer: Buffer;
  mimeType: string;
  folder?: "contracts" | "tmp" | "legal-sources";
}): Promise<{ bucket: string; key: string } | null> {
  return s3Service.uploadBuffer({
    userId,
    fileName,
    fileBuffer,
    mimeType,
    folder,
  });
}

export async function deleteDocumentFromStorage(objectKey: string): Promise<boolean> {
  return s3Service.deleteObject(objectKey);
}

export async function extractDocumentWithMetadata({
  fileBuffer,
  mimeType,
  userId,
  fileName,
  existingStorageKey,
}: {
  fileBuffer: Buffer;
  mimeType: string;
  userId: number;
  fileName: string;
  existingStorageKey?: string;
}): Promise<PageAwareExtraction & { storageKey?: string }> {
  let storageKey = existingStorageKey;

  if (!storageKey && s3Service.isEnabled()) {
    const stored = await s3Service.uploadBuffer({
      userId,
      fileName,
      fileBuffer,
      mimeType,
      folder: "contracts",
    });
    storageKey = stored?.key;
  }

  // Always extract locally first ($0 cost); only invoke paid Textract OCR if PDF appears scanned
  const localExtraction = await DocumentProcessor.extractWithPages(fileBuffer, mimeType);

  if (
    !localExtraction.isScannedLikely ||
    mimeType !== "application/pdf" ||
    !storageKey ||
    !isTextractEnabled()
  ) {
    return {
      ...localExtraction,
      storageKey,
    };
  }

  try {
    const bucketName = s3Service.getBucketName();
    const textractJob = await textractClient.send(
      new StartDocumentTextDetectionCommand({
        DocumentLocation: {
          S3Object: {
            Bucket: bucketName,
            Name: storageKey,
          },
        },
      }),
    );

    const jobId = textractJob.JobId;
    if (!jobId) {
      return { ...localExtraction, storageKey };
    }

    let attempts = 0;
    let jobStatus = "IN_PROGRESS";

    while (jobStatus === "IN_PROGRESS" && attempts < 20) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const response = await textractClient.send(
        new GetDocumentTextDetectionCommand({ JobId: jobId }),
      );
      jobStatus = response.JobStatus ?? "FAILED";
      attempts += 1;
    }

    if (jobStatus !== "SUCCEEDED") {
      return { ...localExtraction, storageKey };
    }

    const blocks =
      (await textractClient.send(new GetDocumentTextDetectionCommand({ JobId: jobId }))).Blocks ?? [];

    const pageMap = new Map<number, string[]>();
    for (const block of blocks) {
      if (block.BlockType === "LINE" && typeof block.Text === "string") {
        const pageNum = block.Page ?? 1;
        const lines = pageMap.get(pageNum) ?? [];
        lines.push(block.Text);
        pageMap.set(pageNum, lines);
      }
    }

    const pages = Array.from(pageMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([pageNumber, lines]) => ({
        pageNumber,
        text: DocumentProcessor.cleanText(lines.join("\n")),
      }))
      .filter((p) => p.text.length > 0);

    const fullText = pages.map((p) => p.text).join("\n\n");
    if (fullText.trim().length > localExtraction.fullText.length) {
      return {
        fullText,
        pages,
        pageCount: Math.max(localExtraction.pageCount, pages.length),
        isScannedLikely: false,
        storageKey,
      };
    }

    return { ...localExtraction, storageKey };
  } catch {
    return { ...localExtraction, storageKey };
  }
}

export async function extractTextWithFallback({
  fileBuffer,
  mimeType,
  userId,
  fileName,
}: {
  fileBuffer: Buffer;
  mimeType: string;
  userId: number;
  fileName: string;
}): Promise<string> {
  const result = await extractDocumentWithMetadata({
    fileBuffer,
    mimeType,
    userId,
    fileName,
  });
  return result.fullText;
}
