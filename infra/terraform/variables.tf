variable "project_name" {
  description = "Project identifier used for naming and tagging resources."
  type        = string
  default     = "lex-ai"
}

variable "environment" {
  description = "Deployment environment (dev or prod)."
  type        = string
  default     = "dev"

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
  description = "Safety switch: keep false for ₹0 free hosting (Vercel + Render + Neon). Set true only when explicitly migrating to AWS."
  type        = bool
  default     = false
}

variable "enable_bedrock_iam" {
  description = "Whether to attach Amazon Bedrock InvokeModel IAM permissions (Bedrock is pay-per-token; disabled by default)."
  type        = bool
  default     = false
}

variable "s3_bucket_name" {
  description = "Globally unique S3 bucket name for legal documents (only used when enable_aws_resources = true)."
  type        = string
  default     = "lex-ai-legal-docs-dev-placeholder"
}

variable "frontend_url" {
  description = "Allowed frontend origin for S3 CORS presigned uploads (e.g. Vercel URL)."
  type        = string
  default     = "http://localhost:5173"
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
  description = "CloudWatch log retention in days (7 or 30 to stay within Free Tier 5GB limit)."
  type        = number
  default     = 7
}

variable "enable_budget_alarm" {
  description = "Create an AWS Budgets monthly spend alert when AWS resources are enabled."
  type        = bool
  default     = false
}

variable "monthly_budget_usd" {
  description = "Monthly budget threshold in USD for AWS Budgets alert."
  type        = string
  default     = "5"
}

variable "budget_alert_emails" {
  description = "Email addresses notified if AWS spend reaches budget threshold."
  type        = list(string)
  default     = []
}
