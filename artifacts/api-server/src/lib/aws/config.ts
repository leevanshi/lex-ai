import { S3Client } from "@aws-sdk/client-s3";
import { TextractClient } from "@aws-sdk/client-textract";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { config } from "../config.ts";

export interface AwsRuntimeSettings {
  region: string;
  storageProvider: "none" | "s3" | "r2";
  bucketName?: string;
  documentPrefix: string;
  s3Endpoint?: string;
  hasExplicitCredentials: boolean;
}

export function resolveS3Endpoint(): string | undefined {
  if (config.AWS_S3_ENDPOINT) return config.AWS_S3_ENDPOINT;
  if (config.STORAGE_PROVIDER === "r2" && config.R2_ACCOUNT_ID) {
    return `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  }
  return undefined;
}

export function getAwsRuntimeSettings(): AwsRuntimeSettings {
  return {
    region: config.AWS_REGION || "ap-south-1",
    storageProvider: config.STORAGE_PROVIDER,
    bucketName: config.AWS_S3_BUCKET_NAME || undefined,
    documentPrefix: config.AWS_S3_DOCUMENT_PREFIX || "documents",
    s3Endpoint: resolveS3Endpoint(),
    hasExplicitCredentials: Boolean(config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY),
  };
}

export function createS3Client(): S3Client {
  const settings = getAwsRuntimeSettings();
  return new S3Client({
    region: settings.storageProvider === "r2" ? "auto" : settings.region,
    ...(settings.s3Endpoint ? { endpoint: settings.s3Endpoint, forcePathStyle: true } : {}),
    ...(config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY
      ? {
          credentials: {
            accessKeyId: config.AWS_ACCESS_KEY_ID,
            secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
          },
        }
      : {}),
  });
}

export function createTextractClient(): TextractClient {
  return new TextractClient({
    region: config.AWS_REGION || "ap-south-1",
    ...(config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY
      ? {
          credentials: {
            accessKeyId: config.AWS_ACCESS_KEY_ID,
            secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
          },
        }
      : {}),
  });
}

export function createBedrockClient(): BedrockRuntimeClient {
  return new BedrockRuntimeClient({
    region: config.AWS_REGION || "ap-south-1",
    ...(config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY
      ? {
          credentials: {
            accessKeyId: config.AWS_ACCESS_KEY_ID,
            secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
          },
        }
      : {}),
  });
}
