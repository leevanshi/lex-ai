import { randomUUID } from "crypto";
import path from "path";

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
]);

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([".pdf", ".docx", ".doc", ".txt"]);

export function sanitizeUploadFileName(fileName: string): string {
  const base = fileName.trim().replace(/\\/g, "/").split("/").pop() || "document";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "-").toLowerCase();
  return cleaned.slice(0, 120) || "document";
}

export function validateUploadMetadata(params: {
  fileName: string;
  mimeType: string;
  fileSize: number;
}): { valid: boolean; error?: string } {
  if (!params.fileName || params.fileName.trim().length === 0) {
    return { valid: false, error: "File name is required." };
  }
  const ext = path.extname(params.fileName).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return { valid: false, error: "Unsupported file extension. Allowed: .pdf, .docx, .doc, .txt." };
  }
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(params.mimeType)) {
    return { valid: false, error: `Unsupported MIME type: ${params.mimeType}` };
  }
  if (!Number.isFinite(params.fileSize) || params.fileSize <= 0) {
    return { valid: false, error: "File size must be greater than 0 bytes." };
  }
  if (params.fileSize > MAX_UPLOAD_SIZE_BYTES) {
    return {
      valid: false,
      error: `File exceeds maximum allowed size of ${MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)} MB.`,
    };
  }
  return { valid: true };
}

export function validateFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length === 0) return false;
  if (mimeType === "application/pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    );
  }
  if (mimeType === "application/msword") {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0
    );
  }
  if (mimeType === "text/plain") {
    return !buffer.subarray(0, Math.min(buffer.length, 4096)).includes(0x00);
  }
  return false;
}

export function buildUserScopedObjectKey(
  userId: number,
  fileName: string,
  folder: "contracts" | "tmp" | "legal-sources" = "contracts",
  prefix = "documents"
): string {
  const safeName = sanitizeUploadFileName(fileName);
  const uniqueId = randomUUID();
  const basePrefix = folder === "tmp" ? "tmp" : `${prefix}/${folder}`;
  return `${basePrefix}/user-${userId}/${uniqueId}-${safeName}`;
}

export function assertUserOwnsObjectKey(
  userId: number,
  storageKey: string,
  prefix = "documents"
): boolean {
  if (!storageKey || storageKey.includes("..")) return false;
  const normalized = storageKey.replace(/^\/+/, "");
  const expectedContractPrefix = `${prefix}/contracts/user-${userId}/`;
  const expectedTmpPrefix = `tmp/user-${userId}/`;
  return normalized.startsWith(expectedContractPrefix) || normalized.startsWith(expectedTmpPrefix);
}
