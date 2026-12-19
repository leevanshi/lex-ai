# Lex-AI Terraform Infrastructure (`infra/terraform/`)

Modular Terraform configuration for deploying **Lex-AI** serverlessly on **AWS (`ap-south-1`, Mumbai)** — optimised to stretch AWS Free Tier & credits with zero always-on compute.

## Safety Default vs AWS Credits Deploy

- `variables.tf` keeps `enable_aws_resources = false` by default so accidental plans create **0 AWS resources**.
- To deploy on AWS credits, copy `terraform.tfvars.aws-credits.example` → `terraform.tfvars` (which sets `enable_aws_resources = true`, `enable_serverless_app = true`, `enable_bedrock_iam = false`, and `enable_budget_alarm = true`).

## Directory Layout

- `providers.tf` — Terraform & AWS provider (`ap-south-1`)
- `variables.tf` — Feature flags, provider config, throttling, budget guard
- `main.tf` — Module orchestration (`storage`, `iam_observability`, `api`, `frontend`, optional `ingestion`)
- `outputs.tf` — `app_url`, `api_endpoint`, buckets, CloudFront ID, IAM role, log group, SQS URLs
- `terraform.tfvars.aws-credits.example` — Recommended serverless AWS credits config (Neon Free + Gemini Free)
- `modules/storage/` — Private encrypted S3 bucket for uploaded legal docs + CORS + lifecycle rules
- `modules/iam_observability/` — Least-privilege IAM role (Logs, SSM SecureString, S3, optional Bedrock), `/aws/lambda/...` log group (7-day retention), AWS Budgets alert
- `modules/api/` — API Gateway HTTP API v2 (throttled) + `lex-ai-prod-api` Lambda (`lambda.handler`)
- `modules/frontend/` — Private S3 SPA bucket + CloudFront OAC + SPA viewer-request rewrite + `/api/*` & `/health` same-origin proxy
- `modules/ingestion/` — Optional S3 → SQS (+ DLQ) → Worker Lambda (`enable_async_ingestion = true`)

## Quick Deploy

See [`../../AWS_CREDITS_DEPLOY.md`](../../AWS_CREDITS_DEPLOY.md) for the complete step-by-step guide, or run:

```powershell
pnpm run build:aws
Copy-Item infra/terraform/terraform.tfvars.aws-credits.example infra/terraform/terraform.tfvars
# Edit infra/terraform/terraform.tfvars with unique S3 bucket names & budget email
./scripts/deploy-aws.ps1
```
