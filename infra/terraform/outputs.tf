output "aws_resources_enabled" {
  description = "Indicates whether AWS infrastructure resources are enabled."
  value       = var.enable_aws_resources
}

output "aws_region" {
  description = "Configured AWS region."
  value       = var.aws_region
}

output "s3_bucket_name" {
  description = "Provisioned private S3 bucket name for legal documents."
  value       = var.enable_aws_resources ? module.storage[0].bucket_name : null
}

output "s3_bucket_arn" {
  description = "Provisioned legal documents S3 bucket ARN."
  value       = var.enable_aws_resources ? module.storage[0].bucket_arn : null
}

output "iam_role_arn" {
  description = "Least-privilege IAM execution role ARN."
  value       = var.enable_aws_resources ? module.iam_observability[0].role_arn : null
}

output "cloudwatch_log_group_name" {
  description = "API Lambda CloudWatch log group name."
  value       = var.enable_aws_resources ? module.iam_observability[0].log_group_name : null
}

output "api_function_name" {
  description = "Deployed API Lambda function name."
  value       = var.enable_aws_resources && var.enable_serverless_app ? module.api[0].api_function_name : null
}

output "api_endpoint" {
  description = "Direct API Gateway HTTP API v2 endpoint."
  value       = var.enable_aws_resources && var.enable_serverless_app ? module.api[0].api_endpoint : null
}

output "frontend_bucket_name" {
  description = "Private S3 bucket hosting the React/Vite SPA."
  value       = var.enable_aws_resources && var.enable_serverless_app ? module.frontend[0].spa_bucket_name : null
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID (used for cache invalidations)."
  value       = var.enable_aws_resources && var.enable_serverless_app ? module.frontend[0].cloudfront_distribution_id : null
}

output "app_url" {
  description = "Live HTTPS CloudFront URL serving both the SPA and /api/*."
  value       = var.enable_aws_resources && var.enable_serverless_app ? module.frontend[0].frontend_url : null
}

output "ssm_param_prefix" {
  description = "SSM Parameter Store prefix for runtime secrets."
  value       = var.ssm_param_prefix
}

output "worker_function_name" {
  description = "Async ingestion worker Lambda name (if enable_async_ingestion = true)."
  value       = var.enable_aws_resources && var.enable_async_ingestion ? module.ingestion[0].worker_function_name : null
}

output "ingestion_queue_url" {
  description = "SQS ingestion queue URL (if enable_async_ingestion = true)."
  value       = var.enable_aws_resources && var.enable_async_ingestion ? module.ingestion[0].ingestion_queue_url : null
}
