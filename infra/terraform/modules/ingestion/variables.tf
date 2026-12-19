variable "name_prefix" {
  type = string
}

variable "worker_zip_path" {
  type = string
}

variable "role_id" {
  type = string
}

variable "role_arn" {
  type = string
}

variable "s3_bucket_id" {
  type = string
}

variable "s3_bucket_arn" {
  type = string
}

variable "s3_bucket_name" {
  type = string
}

variable "ssm_param_prefix" {
  type = string
}

variable "ssm_extension_layer_arn" {
  type    = string
  default = ""
}

variable "ai_provider" {
  type    = string
  default = "gemini"
}

variable "embedding_provider" {
  type    = string
  default = "gemini"
}

variable "gemini_model" {
  type    = string
  default = "gemini-2.5-flash"
}

variable "gemini_embedding_model" {
  type    = string
  default = "gemini-embedding-001"
}

variable "log_retention_days" {
  type    = number
  default = 7
}
