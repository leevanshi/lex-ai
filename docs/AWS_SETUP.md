# Lex-AI — AWS Setup & Local Credentials Guide (`AWS_SETUP.md`)

> **Cost Notice**: AWS integration is **optional** (`STORAGE_PROVIDER=none` and `AI_PROVIDER=gemini` run at ₹0). Only follow this guide when you choose to enable S3/Textract/Bedrock in your AWS account (`ap-south-1`).

---

## 1. Prerequisites

1. **AWS Account** with an IAM administrative user (do not use root credentials for daily work).
2. **AWS CLI v2** installed locally (`aws --version`).
3. **Terraform >= 1.6.0** installed locally (`terraform version`) if provisioning `infra/terraform/`.

---

## 2. Configure Local AWS Credentials (Never Hardcode Keys)

Configure a named AWS CLI profile locally:

```bash
aws configure --profile lexai-dev
# AWS Access Key ID: <from IAM User>
# AWS Secret Access Key: <from IAM User>
# Default region name: ap-south-1
# Default output format: json
```

Verify active identity without exposing secrets:

```bash
aws sts get-caller-identity --profile lexai-dev
```

For local Node development, either export `AWS_PROFILE=lexai-dev` or populate `.env` (which is gitignored via `.gitignore`):

```env
AWS_REGION=ap-south-1
STORAGE_PROVIDER=s3
AWS_S3_BUCKET_NAME=lex-ai-legal-docs-dev-<unique-suffix>
AWS_S3_DOCUMENT_PREFIX=documents
```

---

## 3. Enable Amazon Bedrock Model Access (Opt-In Only)

Amazon Bedrock is **not** covered by the AWS Free Tier and bills per token.

1. Open **AWS Console → Amazon Bedrock → Model access** in region **`ap-south-1`** (Mumbai).
2. Request access only for the models you intend to test (recommended budget models: `amazon.titan-embed-text-v2:0`, `amazon.nova-micro-v1:0`, `amazon.nova-lite-v1:0`, or `anthropic.claude-3-haiku-20240307-v1:0`).
3. Set in `.env`:
   ```env
   AI_PROVIDER=bedrock
   AWS_BEDROCK_MODEL_ID=amazon.nova-lite-v1:0
   EMBEDDING_PROVIDER=bedrock
   AWS_BEDROCK_EMBEDDING_MODEL_ID=amazon.titan-embed-text-v2:0
   ```

---

## 4. Provision Optional Infrastructure with Terraform

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars: set enable_aws_resources = true, enable_budget_alarm = true,
# and set budget_alert_emails before applying.
terraform init
terraform validate
terraform plan
# Only after reviewing every planned resource and cost:
terraform apply
```

---

## 5. CloudWatch Monitoring & Alarms

- Lex-AI emits **CloudWatch Embedded Metric Format (EMF)** logs automatically via [cloudwatchService.ts](file:///d:/lex-ai-main/artifacts/api-server/src/lib/aws/cloudwatchService.ts) under namespace `LexAI/Platform`.
- Tracked metrics: `ApiRequestCount`, `ApiResponseLatencyMs`, `ApiErrorCount`, `AIInvocationCount`, `AIInvocationErrors`, `AIInputTokens`, `AIOutputTokens`, `EstimatedAICostUsd`, `DocumentProcessingFailures`, and `StorageBytesUploaded`.
- Terraform configures `7`-day (`dev`) / `30`-day (`prod`) log retention and an optional AWS Budget threshold alert.
