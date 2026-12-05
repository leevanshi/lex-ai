# Lex-AI — AWS Cloud Architecture Design (Phase 2)

> **Target Region**: `ap-south-1` (Mumbai) primary for Indian data residency (DPDPA 2023 alignment) and low latency, with configurable Bedrock cross-region inference profile fallback where required.  
> **Design Philosophy**: Serverless-first, zero always-on compute, student/startup budget-optimised, and incremental migration preserving all existing Express/React/Drizzle functionality.

---

## 1. High-Level AWS Architecture

```mermaid
flowchart TB
    User["User Browser (React 19 + Vite SPA)"]
    Clerk["Clerk Auth (Hosted JWT / Session)"]

    subgraph Edge["Edge & Static Hosting"]
        CF["Amazon CloudFront (HTTPS, OAC, Security Headers)"]
        S3Web["Amazon S3 (Private Frontend Static Bucket)"]
    end

    subgraph API["Serverless API Layer"]
        APIGW["Amazon API Gateway HTTP API (v2)"]
        LambdaAPI["AWS Lambda: lexai-api (Express 5 Adapter)"]
        LambdaStream["AWS Lambda Function URL (RESPONSE_STREAM for /api/ask/stream)"]
    end

    subgraph AsyncDoc["Async Document Processing Pipeline"]
        S3Docs["Amazon S3 (Private Legal Docs & Contracts Bucket, SSE-S3/KMS)"]
        SQS["Amazon SQS (+ DLQ)"]
        LambdaWorker["AWS Lambda: lexai-doc-worker (Extract, Clean, Chunk, Embed)"]
        Textract["Amazon Textract (Optional OCR only for scanned PDFs)"]
    end

    subgraph AI["AI & Retrieval Layer"]
        Bedrock["Amazon Bedrock (Converse / ConverseStream + Titan Embeddings)"]
        DB[("PostgreSQL + pgvector (Neon Serverless / RDS t4g.micro)")]
    end

    subgraph SecObs["Security, Config & Observability"]
        SSM["AWS SSM Parameter Store / Secrets Manager"]
        IAM["AWS IAM (Least-Privilege Execution Roles)"]
        CW["Amazon CloudWatch (Logs, Custom Metrics, Dashboards, Alarms)"]
    end

    User -->|"HTTPS"| CF
    User <-->|"Auth"| Clerk
    CF -->|"Static Assets (OAC)"| S3Web
    CF -->|"/api/*"| APIGW
    CF -->|"/api/ask/stream"| LambdaStream
    APIGW --> LambdaAPI

    User -->|"Presigned PUT/GET (Direct Upload/Download)"| S3Docs
    S3Docs -->|"ObjectCreated Event"| SQS
    SQS --> LambdaWorker
    LambdaWorker -->|"Scanned PDF Fallback Only"| Textract
    LambdaWorker -->|"Embed Chunks"| Bedrock
    LambdaWorker -->|"Store Chunks & Vectors"| DB

    LambdaAPI -->|"Verify JWT / Metadata"| DB
    LambdaAPI -->|"Presigned URLs"| S3Docs
    LambdaAPI -->|"Hybrid FTS + Vector Search"| DB
    LambdaAPI -->|"Converse API"| Bedrock
    LambdaStream -->|"ConverseStream API"| Bedrock

    LambdaAPI -.->|"Config & Secrets"| SSM
    LambdaWorker -.->|"Config & Secrets"| SSM
    LambdaAPI -.->|"Metrics & Redacted Logs"| CW
    LambdaWorker -.->|"Metrics & Redacted Logs"| CW
    IAM -.->|"Scoped Permissions"| LambdaAPI
    IAM -.->|"Scoped Permissions"| LambdaWorker
```

---

## 2. Service Selection & Justification

| Layer | Selected AWS / Cloud Service | Why This Choice (vs. Alternatives) |
| :--- | :--- | :--- |
| **Frontend Hosting** | **Amazon S3 (Private) + CloudFront (OAC)** | Builds directly from `artifacts/lexai/dist/public`. Permanently free up to 1 TB/mo egress on CloudFront, supports custom CSP/HSTS headers, `/api/*` origin routing (avoids CORS complexity), and has no Amplify build-minute limits. |
| **API Runtime** | **API Gateway HTTP API (v2) + AWS Lambda** (`lexai-api`) | HTTP API is ~70% cheaper than REST API ($1.00/M vs $3.50/M requests). Reuses existing Express 5 app via a lightweight serverless HTTP adapter without rewriting routes. |
| **Streaming Endpoint** | **Lambda Function URL (`RESPONSE_STREAM`)** | API Gateway HTTP API buffers responses up to 29s. Routing `/api/ask/stream` to a streaming-enabled Lambda Function URL preserves SSE streaming for `AskLexAI.tsx` at zero extra infrastructure cost. |
| **Document Storage** | **Amazon S3 (Private Bucket)** | Block all public access, default encryption (`SSE-S3` free or `SSE-KMS`), user-scoped key prefixes (`contracts/user-{userId}/...`, `legal-sources/...`), presigned PUT/GET URLs (15-min expiry), lifecycle rules to purge temp uploads after 7 days and transition old archives. |
| **Async Ingestion** | **S3 Event Notifications → SQS (+ DLQ) → Worker Lambda** | Decouples heavy PDF/Textract/chunking/embedding from API request timeouts. Provides automatic retries, dead-letter isolation, and pay-per-invocation scaling. |
| **OCR Fallback** | **Amazon Textract (Conditional)** | Runs `pdf-parse` / `mammoth` locally in Lambda first (cost: $0). Calls Textract **only** when extracted character density indicates a scanned/image PDF, cutting OCR costs by >95%. |
| **LLM & Embeddings** | **Amazon Bedrock (Converse / ConverseStream + Titan Embed)** | Unified Bedrock Converse API supports model swapping via env vars (`CLAUDE` / `AMAZON NOVA` / `LLAMA`) without code rewrites, tracks exact input/output token usage, and enforces strict IAM access with zero data retention by model providers. |
| **Vector & Relational DB** | **PostgreSQL + `pgvector` (Neon Serverless or RDS `db.t4g.micro`)** | Already implemented in `lib/db` with Drizzle ORM, HNSW cosine indexes, and GIN full-text search. Avoids OpenSearch Serverless (~$350–$700/mo minimum OCU floor) and avoids NAT Gateway fees (~$32/mo) when using TLS-secured serverless Postgres outside a VPC. |
| **Secrets & Config** | **AWS SSM Parameter Store (Standard) + optional Secrets Manager** | SSM Standard SecureString parameters cost **$0/mo** (up to 10,000 params) while encrypting keys (`CLERK_SECRET_KEY`, `DATABASE_URL`) with KMS. Secrets Manager ($0.40/secret/mo) reserved only if automated key rotation is required. |
| **Monitoring** | **Amazon CloudWatch** | Structured JSON logs from Pino (`lexai-api`, `lexai-doc-worker`), custom EMF/PutMetricData metrics (`BedrockTokens`, `EstimatedInferenceCost`, `DocumentProcessingFailures`, `RetrievalLatency`), dashboard, and billing/error alarms. |
| **Infrastructure as Code** | **Terraform (`infra/terraform/`)** | Modular, declarative IaC with separate `environments/dev` and `environments/prod` tfvars, remote state support, and zero lock-in to CDK bootstrap stacks. |

---

## 3. Target RAG & Document Lifecycle Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as React SPA (CloudFront)
    participant API as Lambda API (Express)
    participant S3 as S3 Private Bucket
    participant SQS as SQS Queue
    participant Worker as Doc Worker Lambda
    participant DB as PostgreSQL + pgvector
    participant BR as Amazon Bedrock

    User->>UI: Select PDF/DOCX/TXT contract
    UI->>API: POST /api/contracts/presign-upload (Clerk JWT)
    API->>API: Validate user, MIME, size <= 10MB
    API->>S3: Generate Presigned PUT URL (user-scoped key)
    API-->>UI: { uploadUrl, documentKey, contractId }
    UI->>S3: PUT file directly via Presigned URL (HTTPS + SSE)
    S3-->>SQS: ObjectCreated event
    SQS->>Worker: Trigger processing job
    Worker->>S3: GetObject stream
    Worker->>Worker: Extract text (pdf-parse/mammoth; Textract if scanned)
    Worker->>Worker: Clean text + preserve page numbers + chunk
    Worker->>BR: Titan Embed (skip unchanged contentHash + model)
    Worker->>DB: Store chunks, metadata, pageNumber, vector(1536)

    User->>UI: Ask legal / contract question
    UI->>API: POST /api/ask (or /api/ask/stream)
    API->>BR: Embed query (Titan Embed)
    API->>DB: Hybrid Search (pgvector cosine + Postgres FTS + user/doc filters)
    API->>API: Rerank + XML-fence untrusted context (injection defense)
    API->>BR: Converse / ConverseStream API
    BR-->>API: Grounded answer + token usage
    API->>API: CitationService validates [1]/[2] & drops unverified claims
    API->>CW: Log requestId, latency, tokens, estimated cost (no PII/doc text)
    API-->>UI: Answer + Verified Citation Cards (doc title, page, excerpt)
```

---

## 4. Environment Separation (`dev` vs `prod`)

| Aspect | `dev` Environment | `prod` Environment |
| :--- | :--- | :--- |
| **Frontend** | Local Vite (`localhost:5173`) or S3 dev bucket | S3 Private Bucket + CloudFront OAC (`FRONTEND_URL`) |
| **Backend** | Local Express (`localhost:8080`) or Lambda `dev` stage | API Gateway HTTP API + Lambda (`prod` alias) + Function URL |
| **AI Model Default** | `amazon.nova-micro-v1:0` / `anthropic.claude-3-haiku-20240307-v1:0` (or `demo` offline) | `amazon.nova-lite-v1:0` or `anthropic.claude-3-5-sonnet-20240620-v1:0` (configurable) |
| **Embedding Model** | `amazon.titan-embed-text-v2:0` (or `v1`) | `amazon.titan-embed-text-v2:0` (or `v1` 1536-dim) |
| **Database** | Neon Free Tier / Local Docker Postgres + pgvector | Neon Launch / RDS `db.t4g.micro` Multi-AZ optional |
| **S3 Retention** | 7-day auto-expiry on `tmp/` and `uploads/` | 7-day `tmp/` expiry, Intelligent-Tiering after 30 days, versioned bucket |
| **Rate Limits** | `100` req / 15 min | Strict per-IP / per-user throttling + API Gateway burst limits |
| **CloudWatch Logs** | 7-day retention | 30-day retention + SNS billing/error alarms |

---

## 5. Planned Modular Backend Layout (`artifacts/api-server/src/lib/`)

Adapting the requested modules cleanly onto the existing TypeScript layout without duplicating services:
- `aws_config` → `lib/aws/config.ts` (shared AWS SDK v3 clients, region, KMS/bucket/SSM settings)
- `s3_service` → `lib/aws/s3Service.ts` (presigned PUT/GET URLs, private bucket enforcement, metadata tagging, delete, stream download)
- `bedrock_service` → `lib/ai/providers/bedrock.ts` (upgraded to Bedrock **Converse** & **ConverseStream** APIs, token usage, latency, retries)
- `embedding_service` → `lib/ai/embeddings.ts` (enhanced Bedrock Titan Embed v1/v2 support + hash caching)
- `document_processor` → `lib/documentProcessor.ts` + `lib/documentPipeline.ts` + `lib/ingestion/parser.ts` (page-number preservation + conditional Textract OCR)
- `vector_store` → `lib/retrieval.ts` + `lib/hybridFusion.ts` (pgvector + FTS hybrid search with page refs & user isolation)
- `rag_pipeline` / `legal_ai_service` → `lib/ai/index.ts` + `lib/prompts.ts` + `lib/citations.ts`
- `cloudwatch_service` → `lib/aws/cloudwatchService.ts` (CloudWatch custom metrics, token/cost estimation, redacted audit logging)
- `security_service` → `lib/security.ts` + `lib/auth.ts` + `lib/prompts.ts` (SSM secrets loader, MIME/magic-byte validation, prompt-injection & PII redaction)
