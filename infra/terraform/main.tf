locals {
  name_prefix = "${var.project_name}-${var.environment}"
}

module "storage" {
  count  = var.enable_aws_resources ? 1 : 0
  source = "./modules/storage"

  bucket_name  = var.s3_bucket_name
  frontend_url = var.frontend_url
}

module "iam_observability" {
  count  = var.enable_aws_resources ? 1 : 0
  source = "./modules/iam_observability"

  name_prefix         = local.name_prefix
  s3_bucket_arn       = module.storage[0].bucket_arn
  enable_bedrock_iam  = var.enable_bedrock_iam
  bedrock_model_arns  = var.bedrock_model_arns
  log_retention_days  = var.log_retention_days
  enable_budget_alarm = var.enable_budget_alarm
  monthly_budget_usd  = var.monthly_budget_usd
  budget_alert_emails = var.budget_alert_emails
}
