import { DocumentFormat, IngestionSource } from "./types";
import { logger } from "../logger";

export interface DownloadResult {
  source: IngestionSource;
  contentType: string;
  sizeBytes: number;
}

function assertSafeRemoteUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL provided for document download.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS URLs are allowed for ingestion.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Blocked internal or loopback host for document ingestion.");
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      throw new Error("Blocked private or link-local IP address for document ingestion.");
    }
  }

  return parsed;
}

export class LegalDocumentDownloader {
  private static readonly MAX_DOWNLOAD_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB limit
  private static readonly TIMEOUT_MS = 15000; // 15 seconds

  /**
   * Downloads a remote legal document and determines its format.
   */
  public async download(url: string): Promise<DownloadResult> {
    const safeUrl = assertSafeRemoteUrl(url);
    logger.info({ url: safeUrl.toString() }, "Downloading legal document");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), LegalDocumentDownloader.TIMEOUT_MS);

    try {
      const response = await fetch(safeUrl.toString(), {
        redirect: "error",
        headers: {
          "User-Agent": "LexAI-LegalIngestion/1.0 (+https://lexai.internal)",
          Accept: "text/html,application/xhtml+xml,application/pdf,text/plain,*/*",
        },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`Failed to download document: HTTP ${response.status} ${response.statusText}`);
      }

      const contentType = response.headers.get("content-type") || "";
      const contentLengthHeader = response.headers.get("content-length");
      if (contentLengthHeader && parseInt(contentLengthHeader, 10) > LegalDocumentDownloader.MAX_DOWNLOAD_SIZE_BYTES) {
        throw new Error(
          `Document size (${contentLengthHeader} bytes) exceeds maximum allowable limit of ${LegalDocumentDownloader.MAX_DOWNLOAD_SIZE_BYTES} bytes.`
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.length > LegalDocumentDownloader.MAX_DOWNLOAD_SIZE_BYTES) {
        throw new Error(
          `Downloaded document exceeds maximum allowable limit of ${LegalDocumentDownloader.MAX_DOWNLOAD_SIZE_BYTES} bytes.`
        );
      }

      const format = this.inferFormat(url, contentType);

      const source: IngestionSource = {
        url,
        format,
        buffer,
        text: format !== "pdf" ? buffer.toString("utf-8") : undefined,
      };

      return {
        source,
        contentType,
        sizeBytes: buffer.length,
      };
    } catch (error: any) {
      clearTimeout(timeout);
      logger.error({ err: error, url }, "Error downloading document");
      throw error;
    }
  }

  private inferFormat(url: string, contentType: string): DocumentFormat {
    const lowerType = contentType.toLowerCase();
    if (lowerType.includes("application/pdf") || url.toLowerCase().endsWith(".pdf")) {
      return "pdf";
    }
    if (lowerType.includes("text/html") || url.toLowerCase().endsWith(".html") || url.toLowerCase().endsWith(".htm")) {
      return "html";
    }
    return "txt";
  }
}

export const documentDownloader = new LegalDocumentDownloader();
