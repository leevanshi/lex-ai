import test from "node:test";
import assert from "node:assert/strict";
import { redactLogPayload, UserAiQuotaGuard } from "./security.ts";

test("redactLogPayload masks legal document text and credentials", () => {
  const sanitized = redactLogPayload({
    requestId: "req-1",
    apiKey: "secret-123",
    documentText: "Confidential NDA between Party A and Party B",
    nested: { token: "jwt-xyz", status: "ok" },
  });

  assert.equal(sanitized.requestId, "req-1");
  assert.equal(sanitized.apiKey, "[REDACTED]");
  assert.equal(sanitized.documentText, "[REDACTED]");
  assert.equal(sanitized.nested.token, "[REDACTED]");
  assert.equal(sanitized.nested.status, "ok");
});

test("UserAiQuotaGuard enforces sliding-window per-user AI limits", () => {
  const guard = new UserAiQuotaGuard(2, 60_000);
  const t0 = 1_000_000;

  assert.equal(guard.checkAndConsume("user_1", t0).allowed, true);
  assert.equal(guard.checkAndConsume("user_1", t0 + 100).allowed, true);
  const blocked = guard.checkAndConsume("user_1", t0 + 200);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // After window expires, user is allowed again
  assert.equal(guard.checkAndConsume("user_1", t0 + 61_000).allowed, true);
});
