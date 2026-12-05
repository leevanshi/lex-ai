output "aws_resources_enabled" {
  description = "Indicates whether optional AWS infrastructure resources are enabled."
  value       = var.enable_aws_resources
}

output "aws_region" {
  description = "Configured AWS region."
  value       = var.aws_region
}

output "s3_bucket_name" {
  description = "Provisioned S3 bucket name (null when enable_aws_resources = false)."
  value       = var.enable_aws_resources ? module.storage[0].bucket_name : null
}

output "s3_bucket_arn" {
  description = "Provisioned S3 bucket ARN (null when enable_aws_resources = false)."
  value       = var.enable_aws_resources ? module.storage[0].bucket_arn : null
}

output "iam_role_arn" {
  description = "Least-privilege IAM role ARN for Lex-AI backend (null when enable_aws_resources = false)."
  value       = var.enable_aws_resources ? module.iam_observability[0].role_arn : null
}

output "cloudwatch_log_group_name" {
  description = "CloudWatch log group name (null when enable_aws_resources = false)."
  value       = var.enable_aws_resources ? module.iam_observability[0].log_group_name : null
}
