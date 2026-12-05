variable "name_prefix" {
  type = string
}

variable "s3_bucket_arn" {
  type = string
}

variable "enable_bedrock_iam" {
  type = bool
}

variable "bedrock_model_arns" {
  type = list(string)
}

variable "log_retention_days" {
  type = number
}

variable "enable_budget_alarm" {
  type = bool
}

variable "monthly_budget_usd" {
  type = string
}

variable "budget_alert_emails" {
  type = list(string)
}
