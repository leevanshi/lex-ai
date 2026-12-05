import test from "node:test";
import assert from "node:assert/strict";
import {
  assertUserOwnsObjectKey,
  buildUserScopedObjectKey,
  MAX_UPLOAD_SIZE_BYTES,
  sanitizeUploadFileName,
  validateFileMagicBytes,
  validateUploadMetadata,
} from "./s3Validation.ts";

test("validateUploadMetadata enforces allowed extensions, MIME types, and 10MB cap", () => {
  assert.equal(
    validateUploadMetadata({ fileName: "agreement.pdf", mimeType: "application/pdf", fileSize: 1024 }).valid,
    true
  );
  assert.equal(
    validateUploadMetadata({ fileName: "script.exe", mimeType: "application/pdf", fileSize: 1024 }).valid,
    false
  );
  assert.equal(
    validateUploadMetadata({
      fileName: "oversized.pdf",
      mimeType: "application/pdf",
      fileSize: MAX_UPLOAD_SIZE_BYTES + 1,
    }).valid,
    false
  );
});

test("validateFileMagicBytes verifies PDF, DOCX, and TXT signatures", () => {
  assert.equal(validateFileMagicBytes(Buffer.from("%PDF-1.7 sample"), "application/pdf"), true);
  assert.equal(validateFileMagicBytes(Buffer.from("<html>fake</html>"), "application/pdf"), false);
  assert.equal(
    validateFileMagicBytes(
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]),
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ),
    true
  );
  assert.equal(validateFileMagicBytes(Buffer.from("Plain text contract"), "text/plain"), true);
  assert.equal(validateFileMagicBytes(Buffer.from([0x00, 0x01, 0x02]), "text/plain"), false);
});

test("user-scoped object keys prevent cross-user and path-traversal access", () => {
  const key = buildUserScopedObjectKey(42, "../../Secret Contract!!.pdf", "contracts", "documents");
  assert.ok(key.startsWith("documents/contracts/user-42/"));
  assert.ok(!key.includes(".."));
  assert.equal(assertUserOwnsObjectKey(42, key, "documents"), true);
  assert.equal(assertUserOwnsObjectKey(99, key, "documents"), false);
  assert.equal(assertUserOwnsObjectKey(42, "documents/contracts/user-42/../user-99/file.pdf", "documents"), false);
  assert.equal(sanitizeUploadFileName("C:\\fakepath\\My Contract (Final).pdf"), "my-contract--final-.pdf");
});
