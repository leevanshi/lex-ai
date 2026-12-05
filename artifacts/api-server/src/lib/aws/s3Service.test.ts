import test from "node:test";
import assert from "node:assert/strict";

// Ensure config.ts Zod validation passes in isolated CI environments without .env
process.env.DATABASE_URL ||= "postgresql://localhost:5432/lexai_test";
process.env.CLERK_PUBLISHABLE_KEY ||= "pk_test_mock";
process.env.CLERK_SECRET_KEY ||= "sk_test_mock";
process.env.STORAGE_PROVIDER = "s3";
process.env.AWS_S3_BUCKET_NAME = "lexai-test-bucket";
process.env.AWS_REGION = "ap-south-1";

const { S3StorageService } = await import("./s3Service.ts");

test("S3StorageService generates user-scoped presigned upload & download URLs with mocked client", async () => {
  const sentCommands: any[] = [];
  const mockClient = {
    send: async (cmd: any) => {
      sentCommands.push(cmd);
      return {};
    },
  } as any;

  const mockPresigner = async (_client: any, command: any, options: { expiresIn: number }) => {
    const bucket = command.input.Bucket;
    const key = command.input.Key;
    return `https://${bucket}.s3.ap-south-1.amazonaws.com/${key}?X-Amz-Expires=${options.expiresIn}`;
  };

  const svc = new S3StorageService({ client: mockClient, presigner: mockPresigner });
  assert.equal(svc.isEnabled(), true);

  const upload = await svc.createPresignedUploadUrl({
    userId: 7,
    fileName: "Vendor NDA.pdf",
    mimeType: "application/pdf",
    fileSize: 2048,
  });

  assert.equal(upload.bucket, "lexai-test-bucket");
  assert.ok(upload.storageKey.startsWith("documents/contracts/user-7/"));
  assert.ok(upload.uploadUrl.includes("X-Amz-Expires=900"));
  assert.equal(upload.requiredHeaders["x-amz-server-side-encryption"], "AES256");

  const download = await svc.createPresignedDownloadUrl({
    userId: 7,
    storageKey: upload.storageKey,
    downloadFileName: "Vendor NDA.pdf",
  });
  assert.ok(download.downloadUrl.includes("X-Amz-Expires=600"));

  await assert.rejects(
    () =>
      svc.createPresignedDownloadUrl({
        userId: 999,
        storageKey: upload.storageKey,
      }),
    /Unauthorized storage key access/
  );

  const deleted = await svc.deleteObject(upload.storageKey);
  assert.equal(deleted, true);
  assert.equal(sentCommands.length, 1);
  assert.equal(sentCommands[0].input.Key, upload.storageKey);
});
