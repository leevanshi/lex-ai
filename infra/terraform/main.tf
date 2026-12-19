locals {
  name_prefix = "${var.project_name}-${var.environment}"
  cors_origins = distinct(compact([
    for o in split(",", var.frontend_url) : trimspace(o)
  ]))
}

module "storage" {
  count  = var.enable_aws_resources ? 1 : 0
  source = "./modules/storage"

  bucket_name     = var.s3_bucket_name
  allowed_origins = length(local.cors_origins) > 0 ? local.cors_origins : ["http://localhost:5173"]
}

module "iam_observability" {
  count  = var.enable_aws_resources ? 1 : 0
  source = "./modules/iam_observability"

  name_prefix         = local.name_prefix
  aws_region          = var.aws_region
  s3_bucket_arn       = module.storage[0].bucket_arn
  ssm_param_prefix    = var.ssm_param_prefix
  enable_bedrock_iam  = var.enable_bedrock_iam
  bedrock_model_arns  = var.bedrock_model_arns
  log_retention_days  = var.log_retention_days
  enable_budget_alarm = var.enable_budget_alarm
  monthly_budget_usd  = var.monthly_budget_usd
  budget_alert_emails = var.budget_alert_emails
}

module "api" {
  count  = var.enable_aws_resources && var.enable_serverless_app ? 1 : 0
  source = "./modules/api"

  name_prefix                = local.name_prefix
  lambda_zip_path            = abspath("${path.module}/${var.api_lambda_zip_path}")
  role_arn                   = module.iam_observability[0].role_arn
  log_group_name             = module.iam_observability[0].log_group_name
  s3_bucket_name             = module.storage[0].bucket_name
  storage_provider           = var.storage_provider
  ai_provider                = var.ai_provider
  gemini_model               = var.gemini_model
  gemini_api_base_url        = var.gemini_api_base_url
  groq_model                 = var.groq_model
  embedding_provider         = var.embedding_provider
  gemini_embedding_model     = var.gemini_embedding_model
  reranker_provider          = var.reranker_provider
  bedrock_model_id           = var.bedrock_model_id
  bedrock_embedding_model_id = var.bedrock_embedding_model_id
  frontend_url               = var.frontend_url
  ssm_param_prefix           = var.ssm_param_prefix
  ssm_extension_layer_arn    = var.ssm_extension_layer_arn
  api_throttle_rate_limit    = var.api_throttle_rate_limit
  api_throttle_burst_limit   = var.api_throttle_burst_limit

  depends_on = [module.iam_observability]
}

module "frontend" {
  count  = var.enable_aws_resources && var.enable_serverless_app ? 1 : 0
  source = "./modules/frontend"

  name_prefix     = local.name_prefix
  bucket_name     = var.frontend_bucket_name
  api_domain_name = module.api[0].api_domain_name
}

module "ingestion" {
  count  = var.enable_aws_resources && var.enable_async_ingestion ? 1 : 0
  source = "./modules/ingestion"

  name_prefix             = local.name_prefix
  worker_zip_path         = abspath("${path.module}/${var.worker_lambda_zip_path}")
  role_id                 = module.iam_observability[0].role_id
  role_arn                = module.iam_observability[0].role_arn
  s3_bucket_id            = module.storage[0].bucket_name
  s3_bucket_arn           = module.storage[0].bucket_arn
  s3_bucket_name          = module.storage[0].bucket_name
  ssm_param_prefix        = var.ssm_param_prefix
  ssm_extension_layer_arn = var.ssm_extension_layer_arn
  ai_provider             = var.ai_provider
  embedding_provider      = var.embedding_provider
  gemini_model            = var.gemini_model
  gemini_embedding_model  = var.gemini_embedding_model
  log_retention_days      = var.log_retention_days

  depends_on = [module.iam_observability]
}
