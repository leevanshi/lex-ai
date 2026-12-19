variable "name_prefix" {
  type = string
}

variable "lambda_zip_path" {
  description = "Path to the built API Lambda deployment ZIP archive."
  type        = string
}

variable "role_arn" {
  type = string
}

variable "log_group_name" {
  type = string
}

variable "s3_bucket_name" {
  type = string
}

variable "storage_provider" {
  description = "Storage provider ('none' for DB-only or 's3' to store uploaded docs in private S3)."
  type        = string
  default     = "s3"
}

variable "ai_provider" {
  type    = string
  default = "gemini"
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

variable "frontend_url" {
  description = "Comma-separated allowed CORS origins (updated with CloudFront domain after first deploy if no custom domain is set)."
  type        = string
  default     = "http://localhost:5173"
}

variable "ssm_param_prefix" {
  description = "SSM Parameter Store prefix for runtime secrets (e.g. /lex-ai/dev)."
  type        = string
}

variable "ssm_extension_layer_arn" {
  description = "Optional AWS Parameters and Secrets Lambda Extension layer ARN (empty string skips attaching the layer)."
  type        = string
  default     = ""
}

variable "lambda_memory_mb" {
  type    = number
  default = 512
}

variable "lambda_timeout_seconds" {
  type    = number
  default = 29
}

variable "api_throttle_rate_limit" {
  description = "API Gateway steady-state requests per second (protects AWS credits from runaway traffic)."
  type        = number
  default     = 25
}

variable "api_throttle_burst_limit" {
  description = "API Gateway burst request limit."
  type        = number
  default     = 50
}

variable "bedrock_model_id" {
  type    = string
  default = "amazon.nova-lite-v1:0"
}

variable "bedrock_embedding_model_id" {
  type    = string
  default = "amazon.titan-embed-text-v2:0"
}
