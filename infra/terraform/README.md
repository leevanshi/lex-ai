# Lex-AI Terraform Infrastructure (`infra/terraform/`)

Modular Terraform configuration prepared for **optional** AWS migration (`ap-south-1`, Mumbai).

## Cost-Protection Safety Default

By default, `enable_aws_resources = false` and `enable_bedrock_iam = false` in `variables.tf` and `terraform.tfvars.example`.
While `enable_aws_resources = false`:
- **0 AWS resources are created**.
- Lex-AI runs at **₹0/month** on **Vercel Hobby + Render Free + Neon Free PostgreSQL + Gemini/Groq Free Tier**.

## Directory Layout

- `providers.tf` — Terraform & AWS provider configuration (`ap-south-1`)
- `variables.tf` — Environment, safety toggles, S3/Bedrock/CloudWatch variables
- `main.tf` — Conditional module orchestration (`storage`, `iam_observability`)
- `outputs.tf` — Bucket, IAM role, and CloudWatch log group outputs
- `terraform.tfvars.example` — Sample variable configuration
- `modules/storage/` — Private encrypted S3 bucket, public access block, CORS, 7-day lifecycle cleanup
- `modules/iam_observability/` — Least-privilege IAM role, CloudWatch log group, optional AWS Budget alert

## Commands (Do Not Apply Without Approval)

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform validate
terraform plan
```

Only run `terraform apply` after reviewing `terraform plan`, verifying AWS Free Tier / billing limits, and configuring a budget alarm.
