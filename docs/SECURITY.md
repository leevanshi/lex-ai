# Lex-AI — Security Architecture & Controls (`SECURITY.md`)

---

## 1. Authentication & Authorization
- **Clerk JWT Sessions (`lib/auth.ts`)**: All sensitive endpoints (`/api/ask`, `/api/ask/stream`, `/api/ingest`, `/api/documents*`, `/api/contracts*`, `/api/users*`, `/api/subscriptions*`) are protected by `requireAuth`.
- **Ownership Isolation**:
  - Contract endpoints derive `user.id` exclusively from the verified Clerk session (`usersTable.clerkId`) — never trusting client-supplied `userId` in body/params.
  - S3/R2 object keys are scoped to `documents/contracts/user-{userId}/...` and checked by `assertUserOwnsObjectKey` against `..` traversal and cross-tenant access.

---

## 2. API & Transport Hardening (`src/app.ts`)
- **HTTP Security Headers**: `helmet` enabled (`x-powered-by` disabled).
- **Strict CORS Allowlist**: Driven by `FRONTEND_URL` (rejecting unlisted browser origins with HTTP `403`).
- **Rate Limiting & Quota Protection**: `app.set("trust proxy", 1)` + `express-rate-limit` (`RATE_LIMIT_REQUESTS` / `RATE_LIMIT_WINDOW`) + per-user sliding-window AI quota guard (`UserAiQuotaGuard` in [security.ts](file:///d:/lex-ai-main/artifacts/api-server/src/lib/security.ts)).
- **Payload Limits**: Express JSON/urlencoded body capped at `2mb`; Multer file uploads capped at `10mb`, single file per request.

---

## 3. File Upload & Document Ingestion Defense
- **Triple-Layer File Validation (`lib/aws/s3Validation.ts`)**:
  1. Extension allowlist (`.pdf`, `.docx`, `.doc`, `.txt`)
  2. MIME type allowlist
  3. Binary magic-byte signature verification (`%PDF-`, `PK\x03\x04`, OLE2, non-null UTF-8)
- **Private Storage**: Terraform configures S3 with `block_public_acls`, `block_public_policy`, `ignore_public_acls`, `restrict_public_buckets`, and `AES256` server-side encryption. Downloads/uploads use short-lived presigned URLs (10–15 min TTL).

---

## 4. Prompt Injection & Secret Leakage Protection
- **Untrusted Data Isolation (`lib/prompts.ts`, `lib/ai/index.ts`)**:
  - Uploaded contracts and retrieved legal statutes are treated strictly as untrusted data enclosed in `<retrieved_legal_context>` / `<retrieved_contract_context>`.
  - `sanitizeUntrustedText` strips XML delimiter spoofing and instruction-override phrases (`ignore previous instructions`, `reveal system prompt`, `print process.env`).
- **Output Redaction (`redactSecretLeakage`, `redactLogPayload`)**:
  - Masks API keys (`sk-*`, `AKIA*`), Postgres connection strings, JWTs, and raw legal document text in both AI outputs and Pino/CloudWatch logs.
- **Citation Verification (`lib/citations.ts`)**:
  - Drops out-of-range `[N]` citations and hallucinated external URLs; permits only `http:` / `https:` URLs originating from verified retrieved sources.
