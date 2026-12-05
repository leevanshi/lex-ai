# Lex-AI — AWS Cost Estimation & Budget Optimisation Guide (Phase 2)

> **Important Notice**: Prices below are **approximate USD estimates** (based on standard AWS `us-east-1` / `ap-south-1` on-demand pricing) for planning a student/startup deployment. Actual billing depends on AWS region, foundation model selection, and traffic volume. **Amazon Bedrock has NO Always-Free tier.** No AWS resources have been provisioned.

---

## 1. Estimated Monthly Cost by Traffic Tier

### Scenario A: Student / Early MVP (~500 queries/mo, 50 uploaded documents/mo, ~1,000 pages)
| Service | Usage Estimate | Free Tier Eligible? | Est. Monthly Cost |
| :--- | :--- | :--- | :--- |
| **S3 (Frontend + Docs)** | < 2 GB storage, ~5,000 requests | Yes (5 GB, 20K GET, 2K PUT for 12 mos) | **$0.00 – $0.10** |
| **CloudFront** | < 10 GB egress, < 100K requests | **Yes (Always Free: 1 TB + 10M req/mo)** | **$0.00** |
| **API Gateway (HTTP API v2)** | ~50K requests/mo | Yes (1M req/mo for 12 mos; then $1.00/M) | **$0.00 – $0.05** |
| **AWS Lambda (API + Worker)** | ~55K invocations (~15K GB-s) | **Yes (Always Free: 1M req + 400K GB-s/mo)** | **$0.00** |
| **Amazon SQS** | ~500 messages/mo | **Yes (Always Free: 1M req/mo)** | **$0.00** |
| **Amazon Textract** | ~50 scanned pages (fallback only) | Yes (1K pages/mo first 3 mos; then $1.50/1K) | **$0.00 – $0.08** |
| **PostgreSQL + pgvector** | Neon Free Tier (0.5 GB) *or* RDS `db.t4g.micro` (12-mo free tier) | Yes (Neon Always Free / RDS 750 hrs/mo 12 mos) | **$0.00** |
| **SSM Parameter Store (Standard)** | ~10 SecureString parameters | **Yes (Always Free up to 10K params)** | **$0.00** |
| **CloudWatch Logs & Metrics** | < 1 GB logs, < 5 custom metrics, 3 alarms | **Yes (Always Free: 5 GB ingestion, 10 metrics, 10 alarms)** | **$0.00** |
| **Amazon Bedrock (Embeddings)** | ~150K input tokens (Titan Embed v2) | **No** | **~$0.01** |
| **Amazon Bedrock (LLM — Nova Micro/Lite or Haiku)** | ~1.5M input + 300K output tokens | **No** | **$0.25 – $1.50** |
| **Amazon Bedrock (LLM — Claude 3.5 Sonnet)** | Same volume (~1.5M in / 300K out) | **No** | *~$9.00* (optional upgrade) |
| **TOTAL (Cost-Optimised Model)** | | | **~$0.26 – $1.75 / month** |

### Scenario B: Growing Startup (~10,000 queries/mo, 500 documents/mo, ~10,000 pages)
| Service | Usage Estimate | Est. Monthly Cost |
| :--- | :--- | :--- |
| **S3 + CloudFront** | 15 GB docs + 50 GB CDN egress | **$0.35** (CloudFront egress < 1 TB still $0) |
| **API Gateway HTTP API + Lambda + SQS** | ~250K API calls + 500 worker runs | **$0.00 – $0.50** (within free tiers) |
| **Amazon Textract (10% scanned PDFs)** | ~1,000 scanned pages/mo | **~$1.50** |
| **Database (Neon Launch ~$19 or RDS `db.t4g.micro` ~$13–$15)** | Managed Postgres + pgvector | **$13.00 – $19.00** |
| **CloudWatch** | ~3 GB logs + dashboard ($3/mo after 3 free) | **$0.00 – $3.00** |
| **Amazon Bedrock (Titan Embed v2)** | ~2M input tokens | **~$0.04** |
| **Amazon Bedrock (Nova Lite / Claude Haiku)** | ~25M input + 5M output tokens | **~$3.50 – $12.00** |
| **TOTAL** | | **~$18.40 – $35.40 / month** |

---

## 2. Free-Tier Eligibility Summary

| Service | Always Free Tier | 12-Month Free Tier | Notes |
| :--- | :--- | :--- | :--- |
| **CloudFront** | 1 TB egress + 10M HTTP/S req/mo | — | Covers typical student/startup frontend traffic |
| **AWS Lambda** | 1M requests + 400K GB-sec/mo | — | Covers API + async document worker |
| **Amazon SQS** | 1M requests/mo | — | Async ingestion queue |
| **CloudWatch** | 5 GB log ingestion, 10 custom metrics, 10 alarms, 3 dashboards | — | Keep log retention at 7–30 days to stay < 5 GB storage |
| **SSM Parameter Store** | 10,000 Standard parameters | — | Replaces Secrets Manager ($0.40/secret/mo) |
| **Amazon S3** | — | 5 GB Standard, 20K GET, 2K PUT | ~$0.023–$0.025/GB-mo after 12 months |
| **API Gateway HTTP API** | — | 1M calls/mo | $1.00/M calls after 12 months |
| **RDS PostgreSQL** | — | 750 hrs/mo `db.t3/t4g.micro` + 20 GB | Or use Neon Serverless Free Tier ($0/mo) |
| **Amazon Textract** | — | 1,000 pages/mo (first **3 months** only) | ~$1.50 per 1,000 pages afterward |
| **Amazon Bedrock** | **None** | **None** | Strictly pay-per-token; protect with budgets & token caps |

---

## 3. Potential Unexpected Charges (Cost Traps to Avoid)

1. **Amazon OpenSearch Serverless Trap (~$350 – $700+/month minimum)**:
   - OpenSearch Serverless bills a minimum OCU floor (2–4 OCUs continuously running even with **zero queries**). Using `pgvector` inside PostgreSQL eliminates this fixed ~$350–$700/mo bill.
2. **VPC + NAT Gateway Trap (~$32.40+/month + Interface Endpoints)**:
   - Placing Lambda inside private VPC subnets to reach RDS requires either a NAT Gateway ($0.045/hr ≈ $32.40/mo) or multiple VPC Interface Endpoints (Bedrock, SSM, CloudWatch Logs at ~$7.20/mo each) for outbound AWS API calls.
   - **Mitigation**: Keep Lambdas **outside a VPC** and connect over TLS (`sslmode=verify-full`) to Neon Serverless Postgres (or RDS with strict SSL/security rules only if required).
3. **Unbounded Textract Calls on Digital PDFs**:
   - Running Textract on every uploaded PDF instead of checking `pdf-parse` text density first wastes $1.50/1,000 pages unnecessarily.
4. **Prompt / Context Bloat in Bedrock**:
   - Passing 15 full document chunks (~8,000+ input tokens) per query with Claude Sonnet costs ~$0.03–$0.05 per question. Limiting `RETRIEVAL_TOP_K=5`, capping chunk sizes (`500` tokens), and setting `max_tokens=1000–1500` keeps per-query cost 5–10x lower.
5. **Re-embedding Unchanged Corpus on Deploy**:
   - Re-running ingestion without `contentHash + embeddingModel` checks charges repeated embedding fees. Our `Embedder` cache/DB skip prevents duplicate embedding calls.
6. **S3 KMS API Request Costs & Unpurged Temp Uploads**:
   - Using custom KMS CMK ($1/mo + $0.03/10K KMS calls) instead of default `SSE-S3` (`AES256`) adds recurring charges for small files. Use `SSE-S3` by default in `dev`, and lifecycle expiry (7 days) on `tmp/` prefixes.
7. **CloudWatch Logs Infinite Retention**:
   - Default CloudWatch log group retention is "Never Expire", slowly accruing storage costs ($0.03/GB/mo). Enforce `retention_in_days = 7` (`dev`) and `30` (`prod`) in Terraform.

---

## 4. Cheaper Alternatives & Cost Controls Built Into Lex-AI

1. **Model Tiering via Environment Variables**:
   - Use **`amazon.nova-micro-v1:0`** or **`amazon.nova-lite-v1:0`** (or **`anthropic.claude-3-haiku`**) for high-volume Q&A, clause explanations, and summaries; reserve Sonnet only for complex multi-clause contract analysis if needed.
   - Use **`amazon.titan-embed-text-v2:0`** (~5x cheaper per token than Titan Embed v1).
   - Use **`AI_PROVIDER=demo`** / **`ollama`** for zero-cost local development and automated CI tests.
2. **Vector DB Choice**:
   - **Neon Serverless Postgres + `pgvector`** (Free Tier 0.5 GB, scales to zero) or **RDS `db.t4g.micro`** (Free Tier 12 months) instead of OpenSearch Serverless (~$700/mo) or Aurora Serverless v2 (~$43+/mo minimum 0.5 ACU).
3. **Caching & Rate Limiting**:
   - Existing `RATE_LIMIT_REQUESTS` + per-user monthly quota checks (`PLAN_LIMITS` in `documents.ts`) prevent runaway AI spend.
   - `contentHash` + `embeddingModel` deduplication skips redundant embedding calls.
4. **AWS Budgets Alarm (Mandatory Before Provisioning)**:
   - Provision an **AWS Budget** at **$5/month** (warning at 50% / $2.50 and 80% / $4.00 via SNS email) so any unexpected Bedrock or Textract spike alerts immediately.
