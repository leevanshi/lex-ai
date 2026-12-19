variable "project_name" {
  description = "Project identifier used for naming and tagging resources."
  type        = string
  default     = "lex-ai"
}

variable "environment" {
  description = "Deployment environment (dev or prod)."
  type        = string
  default     = "prod"

  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "environment must be either 'dev' or 'prod'."
  }
}

variable "aws_region" {
  description = "Preferred AWS region (Mumbai ap-south-1 for Indian data residency)."
  type        = string
  default     = "ap-south-1"
}

variable "enable_aws_resources" {
  description = "Safety switch: keep false for zero-AWS free hosting (Vercel + Render + Neon). Set true to deploy serverless stack on AWS credits."
  type        = bool
  default     = false
}

variable "enable_serverless_app" {
  description = "Provision API Gateway HTTP API + Lambda + S3 SPA + CloudFront OAC (requires dist-aws/ artifacts built via `pnpm run build:aws`)."
  type        = bool
  default     = true
}

variable "enable_async_ingestion" {
  description = "Provision SQS (+ DLQ) + Worker Lambda triggered by S3 documents/ uploads (Always Free tier covers low volume)."
  type        = bool
  default     = false
}

variable "enable_bedrock_iam" {
  description = "Whether to attach Amazon Bedrock InvokeModel IAM permissions (Bedrock bills per token; disabled by default when using Gemini/Groq)."
  type        = bool
  default     = false
}

variable "s3_bucket_name" {
  description = "Globally unique private S3 bucket name for uploaded legal documents."
  type        = string
  default     = "lex-ai-legal-docs-dev-placeholder"
}

variable "frontend_bucket_name" {
  description = "Globally unique private S3 bucket name for the React/Vite SPA static build."
  type        = string
  default     = "lex-ai-spa-dev-placeholder"
}

variable "frontend_url" {
  description = "Comma-separated allowed CORS origins (e.g. CloudFront URL or custom domain)."
  type        = string
  default     = "http://localhost:5173"
}

variable "api_lambda_zip_path" {
  description = "Path to the compiled API Lambda zip built by `pnpm run build:aws`."
  type        = string
  default     = "../../dist-aws/api-lambda.zip"
}

variable "worker_lambda_zip_path" {
  description = "Path to the compiled ingestion worker Lambda zip built by `pnpm run build:aws`."
  type        = string
  default     = "../../dist-aws/worker-lambda.zip"
}

variable "ssm_param_prefix" {
  description = "AWS SSM Parameter Store prefix where secrets are stored as SecureString (free Standard tier)."
  type        = string
  default     = "/lex-ai/prod"
}

variable "ssm_extension_layer_arn" {
  description = "AWS Parameters and Secrets Lambda Extension layer ARN (x86_64). Default matches ap-south-1."
  type        = string
  default     = "arn:aws:lambda:ap-south-1:176022468876:layer:AWS-Parameters-and-Secrets-Lambda-Extension:169"
}

variable "storage_provider" {
  description = "Storage backend: 'none' (Neon DB text only) or 's3' (private S3 bucket)."
  type        = string
  default     = "s3"
}

variable "ai_provider" {
  description = "Primary LLM provider (gemini, groq, bedrock, demo)."
  type        = string
  default     = "gemini"
}

variable "gemini_model" {
  type    = string
  default = "gemini-2.5-flash"
}

variable "gemini_api_base_url" {
  type    = string
  default = "https://generativelanguage.googleapis.com/v1beta"
}

variable "groq_model" {
  type    = string
  default = "llama-3.3-70b-versatile"
}

variable "embedding_provider" {
  type    = string
  default = "gemini"
}

variable "gemini_embedding_model" {
  type    = string
  default = "gemini-embedding-001"
}

variable "reranker_provider" {
  type    = string
  default = "lexical"
}

variable "bedrock_model_id" {
  type    = string
  default = "amazon.nova-lite-v1:0"
}

variable "bedrock_embedding_model_id" {
  type    = string
  default = "amazon.titan-embed-text-v2:0"
}

variable "bedrock_model_arns" {
  description = "Scoped Amazon Bedrock foundation model ARNs allowed when enable_bedrock_iam = true."
  type        = list(string)
  default = [
    "arn:aws:bedrock:ap-south-1::foundation-model/amazon.titan-embed-text-v2:0",
    "arn:aws:bedrock:ap-south-1::foundation-model/anthropic.claude-3-haiku-20240307-v1:0",
    "arn:aws:bedrock:ap-south-1::foundation-model/amazon.nova-lite-v1:0"
  ]
}

variable "log_retention_days" {
  description = "CloudWatch log retention in days (7 or 14 to stay well within Free Tier 5 GB limit)."
  type        = number
  default     = 7
}

variable "api_throttle_rate_limit" {
  description = "Steady-state API Gateway req/sec limit to guard AWS credits."
  type        = number
  default     = 25
}

variable "api_throttle_burst_limit" {
  description = "Burst API Gateway req limit to guard AWS credits."
  type        = number
  default     = 50
}

variable "enable_budget_alarm" {
  description = "Create an AWS Budgets monthly spend alert when AWS resources are enabled."
  type        = bool
  default     = true
}

variable "monthly_budget_usd" {
  description = "Monthly budget threshold in USD for AWS Budgets alert."
  type        = string
  default     = "10"
}

variable "budget_alert_emails" {
  description = "Email addresses notified if AWS spend approaches the budget threshold."
  type        = list(string)
  default     = []
}
