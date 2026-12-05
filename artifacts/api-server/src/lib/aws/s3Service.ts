import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { config } from "../config.ts";
import { createS3Client, getAwsRuntimeSettings } from "./config.ts";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  assertUserOwnsObjectKey,
  buildUserScopedObjectKey,
  MAX_UPLOAD_SIZE_BYTES,
  sanitizeUploadFileName,
  validateFileMagicBytes,
  validateUploadMetadata,
} from "./s3Validation.ts";

export {
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  assertUserOwnsObjectKey,
  buildUserScopedObjectKey,
  MAX_UPLOAD_SIZE_BYTES,
  sanitizeUploadFileName,
  validateFileMagicBytes,
  validateUploadMetadata,
};

export interface S3UploadParams {
  userId: number;
  fileName: string;
  fileBuffer: Buffer;
  mimeType: string;
  folder?: "contracts" | "tmp" | "legal-sources";
}

export interface PresignedUploadResult {
  uploadUrl: string;
  storageKey: string;
  bucket: string;
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
}

export interface PresignedDownloadResult {
  downloadUrl: string;
  storageKey: string;
  expiresInSeconds: number;
}

export type S3PresignerFn = (
  client: S3Client,
  command: PutObjectCommand | GetObjectCommand,
  options: { expiresIn: number }
) => Promise<string>;

export class S3StorageService {
  private client: S3Client;
  private presign: S3PresignerFn;

  constructor(deps?: { client?: S3Client; presigner?: S3PresignerFn }) {
    this.client = deps?.client ?? createS3Client();
    this.presign = deps?.presigner ?? (getSignedUrl as unknown as S3PresignerFn);
  }

  public isEnabled(): boolean {
    const settings = getAwsRuntimeSettings();
    return settings.storageProvider !== "none" && Boolean(settings.bucketName);
  }

  public getBucketName(): string {
    const bucket = config.AWS_S3_BUCKET_NAME;
    if (!bucket) {
      throw new Error("Object storage bucket (AWS_S3_BUCKET_NAME) is not configured.");
    }
    return bucket;
  }

  public async createPresignedUploadUrl(params: {
    userId: number;
    fileName: string;
    mimeType: string;
    fileSize: number;
    folder?: "contracts" | "tmp";
    expiresInSeconds?: number;
  }): Promise<PresignedUploadResult> {
    const validation = validateUploadMetadata(params);
    if (!validation.valid) {
      throw new Error(validation.error);
    }
    if (!this.isEnabled()) {
      throw new Error("Object storage is disabled (STORAGE_PROVIDER=none).");
    }

    const bucket = this.getBucketName();
    const storageKey = buildUserScopedObjectKey(params.userId, params.fileName, params.folder || "contracts");
    const expiresInSeconds = params.expiresInSeconds ?? 900; // 15 mins
    const useSse = config.STORAGE_PROVIDER === "s3";

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      ContentType: params.mimeType,
      ContentLength: params.fileSize,
      ...(useSse ? { ServerSideEncryption: "AES256" } : {}),
      Metadata: {
        userId: String(params.userId),
        originalFileName: sanitizeUploadFileName(params.fileName),
      },
    });

    const uploadUrl = await this.presign(this.client, command, { expiresIn: expiresInSeconds });

    return {
      uploadUrl,
      storageKey,
      bucket,
      expiresInSeconds,
      requiredHeaders: {
        "Content-Type": params.mimeType,
        ...(useSse ? { "x-amz-server-side-encryption": "AES256" } : {}),
      },
    };
  }

  public async createPresignedDownloadUrl(params: {
    userId: number;
    storageKey: string;
    downloadFileName?: string;
    expiresInSeconds?: number;
  }): Promise<PresignedDownloadResult> {
    if (!this.isEnabled()) {
      throw new Error("Object storage is disabled (STORAGE_PROVIDER=none).");
    }
    if (!assertUserOwnsObjectKey(params.userId, params.storageKey)) {
      throw new Error("Unauthorized storage key access.");
    }

    const bucket = this.getBucketName();
    const expiresInSeconds = params.expiresInSeconds ?? 600; // 10 mins
    const safeDownloadName = sanitizeUploadFileName(params.downloadFileName || "contract.pdf");

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: params.storageKey,
      ResponseContentDisposition: `attachment; filename="${safeDownloadName}"`,
    });

    const downloadUrl = await this.presign(this.client, command, { expiresIn: expiresInSeconds });

    return {
      downloadUrl,
      storageKey: params.storageKey,
      expiresInSeconds,
    };
  }

  public async uploadBuffer(params: S3UploadParams): Promise<{ bucket: string; key: string } | null> {
    if (!this.isEnabled()) return null;

    const validation = validateUploadMetadata({
      fileName: params.fileName,
      mimeType: params.mimeType,
      fileSize: params.fileBuffer.length,
    });
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const bucket = this.getBucketName();
    const key = buildUserScopedObjectKey(
      params.userId,
      params.fileName,
      params.folder || "contracts"
    );
    const useSse = config.STORAGE_PROVIDER === "s3";

    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: params.fileBuffer,
        ContentType: params.mimeType,
        ...(useSse ? { ServerSideEncryption: "AES256" } : {}),
        Metadata: {
          userId: String(params.userId),
          originalFileName: sanitizeUploadFileName(params.fileName),
        },
      })
    );

    return { bucket, key };
  }

  public async downloadBuffer(storageKey: string): Promise<Buffer> {
    if (!this.isEnabled()) {
      throw new Error("Object storage is disabled (STORAGE_PROVIDER=none).");
    }
    const bucket = this.getBucketName();
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      })
    );

    if (!response.Body) {
      throw new Error("Empty S3 response body.");
    }

    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  public async deleteObject(storageKey: string): Promise<boolean> {
    if (!this.isEnabled() || !storageKey) {
      return false;
    }
    const bucket = this.getBucketName();
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      })
    );
    return true;
  }
}

export const s3Service = new S3StorageService();
