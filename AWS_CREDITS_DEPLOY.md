# Lex-AI — Serverless AWS Credits Deployment Guide

Deploys **Lex-AI** serverlessly in **`ap-south-1` (Mumbai)** with **zero always-on servers**, keeping **Neon Free PostgreSQL (`pgvector`) + Google Gemini / Groq API** so your AWS credits last as long as possible.

---

## 1. Architecture (Same-Origin HTTPS via CloudFront)

```mermaid
flowchart LR
    User["User Browser"] -->|HTTPS| CF["CloudFront + OAC (PriceClass_200)"]
    User <-->|Auth JWT| Clerk["Clerk Free Auth"]
    CF -->|"/* (SPA rewrite fn)"| S3Web["Private S3 (React/Vite SPA)"]
    CF -->|"/api/*, /health, /healthz"| APIGW["API Gateway HTTP API v2 (throttled)"]
    APIGW --> LambdaAPI["AWS Lambda: lex-ai-prod-api (lambda.handler)"]
    LambdaAPI -->|TLS / WebSocket| Neon["Neon Free PostgreSQL + pgvector"]
    LambdaAPI -->|HTTPS| Gemini["Gemini / Groq API"]
    LambdaAPI -->|SecureString read| SSM["SSM Parameter Store (Standard, $0)"]
    LambdaAPI -->|Presigned PUT/GET| S3Docs["Private S3 (Legal Docs)"]
    LambdaAPI -->|EMF JSON logs| CW["CloudWatch Logs (7-day retention)"]
```

- **Why this stretches AWS credits furthest:**
  - **No EC2 / ECS / RDS / NAT Gateway** burning credits 24/7.
  - **CloudFront** serves both the frontend and `/api/*` on **one HTTPS origin** (no cross-origin CORS issues, no paid ACM/load balancer needed for the default `*.cloudfront.net` domain).
  - **SSM Parameter Store Standard** replaces AWS Secrets Manager (`$0/mo` vs `$0.40/secret/mo`).
  - **SSE-S3 (AES256)** avoids KMS CMK monthly fees.
  - **API Gateway throttling (`25 req/s`, `50 burst`) + 7-day log retention + AWS Budget alert (`$10/mo`)** protect your credits from runaway traffic.

---

## 2. Estimated Monthly AWS Cost / Credit Burn (Low–Moderate Usage)

| Service | Free Tier Allowance | Low Usage Est. | After Free Tier |
| :--- | :--- | :--- | :--- |
| **CloudFront** | 1 TB egress + 10M req/mo (Always Free) | **$0.00** | ~$0.00–$0.50 |
| **S3 (SPA + Docs)** | 5 GB, 20K GET, 2K PUT (12-mo free) | **$0.00** | ~$0.02–$0.15 |
| **API Gateway HTTP API v2** | 1M req/mo (12-mo free) | **$0.00** | $1.00 / 1M req |
| **AWS Lambda** | 1M req + 400K GB-sec/mo (Always Free) | **$0.00** | Pennies |
| **SSM Parameter Store (Standard)** | 10,000 params (Always Free) | **$0.00** | **$0.00** |
| **CloudWatch Logs (7d)** | 5 GB ingest/storage (Always Free) | **$0.00** | **$0.00** |
| **Neon DB + Clerk + Gemini** | Free tiers (external) | **$0.00** | **$0.00** |
| **Total** | | **~$0.00 / mo** | **~$0–$2 / mo** |

*(Optional `enable_async_ingestion = true` adds SQS + DLQ + Worker Lambda — SQS includes 1M free requests/mo.)*

---

## 3. Prerequisites (One-Time on Windows)

Install the two CLIs not yet present on this machine:

```powershell
winget install Amazon.AWSCLI
winget install Hashicorp.Terraform
```

Restart your terminal and configure your AWS credentials (use an IAM user, not root):

```powershell
aws configure
# AWS Access Key ID: <your IAM key>
# AWS Secret Access Key: <your IAM secret>
# Default region name: ap-south-1
# Default output format: json

aws sts get-caller-identity
```

> **Note:** Check that your `DATABASE_URL` in `.env` points to your **Neon PostgreSQL (`pgvector`)** URL (not `localhost:5432`) and run `pnpm --filter @workspace/db run push` once if your Neon schema isn't initialized yet.

---

## 4. Deploy Step-by-Step

### Step 1: Prepare `terraform.tfvars`

```powershell
Copy-Item infra/terraform/terraform.tfvars.aws-credits.example infra/terraform/terraform.tfvars
```

Edit `infra/terraform/terraform.tfvars` and replace:
- `s3_bucket_name` — globally unique bucket name for uploaded docs
- `frontend_bucket_name` — globally unique bucket name for the frontend SPA
- `budget_alert_emails` — your email for AWS Budget spend alerts

### Step 2: Upload Runtime Secrets to SSM Parameter Store (Free Standard Tier)

```powershell
./scripts/set-aws-secrets.ps1 -Prefix "/lex-ai/prod" -Region "ap-south-1"
```

Uploads any non-empty secrets (`DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `COHERE_API_KEY`) as encrypted `SecureString` parameters without printing values.

### Step 3: Build & Deploy

```powershell
./scripts/deploy-aws.ps1
```

This script:
1. Runs `node scripts/build-aws.mjs` (creates self-contained `dist-aws/api-lambda.zip`, `dist-aws/worker-lambda.zip`, and `dist-aws/frontend/` with `VITE_API_BASE_URL=""`).
2. Runs `terraform init`, `terraform validate`, and `terraform apply` inside `infra/terraform/`.
3. Syncs `dist-aws/frontend/` to private S3 with proper `Cache-Control` headers (`index.html` = `no-cache`, hashed assets = `immutable`).
4. Invalidates CloudFront (`/*`) and prints your live HTTPS `app_url`.

### Step 4: Final One-Time Post-Deploy Wiring

1. Copy the printed `app_url` (e.g. `https://d123456.cloudfront.net`) into `infra/terraform/terraform.tfvars`:
   ```hcl
   frontend_url = "https://d123456.cloudfront.net"
   ```
   and re-run `terraform -chdir=infra/terraform apply` so CORS on both API Lambda and the S3 docs bucket strictly allow your CloudFront domain.
2. Add your `app_url` to **Clerk Dashboard → Domains / Allowed Origins**.
3. Verify:
   - `https://<your-cloudfront-domain>/health` → `{"status":"ok"}`
   - `https://<your-cloudfront-domain>/api/health` → `{"status":"ok"}`
   - `https://<your-cloudfront-domain>/api/health/ready` → `{"status":"ok","database":"ok",...}`

---

## 5. Known Serverless Notes

- **SSE streaming (`/api/ask/stream`)**: API Gateway HTTP API v2 buffers responses up to 29 seconds rather than streaming tokens live. The frontend (`AskLexAI.tsx`) already falls back cleanly to non-streaming `/api/ask` when the response isn't `text/event-stream`.
- **Re-deploying after code changes**: Re-run `./scripts/deploy-aws.ps1` (it rebuilds zips, updates Lambda + S3 SPA, and invalidates CloudFront).
- **Frontend-only update**: Run `pnpm run build:aws` and `./scripts/deploy-aws.ps1 -SkipTerraform`.
- **Tearing down (stop all AWS resources)**: Empty both S3 buckets first, then run `terraform -chdir=infra/terraform destroy`.
- **Optional Amazon Bedrock**: If you later want to burn AWS credits on Bedrock instead of Gemini, set `enable_bedrock_iam = true`, `ai_provider = "bedrock"`, and enable model access in the `ap-south-1` AWS Console.
