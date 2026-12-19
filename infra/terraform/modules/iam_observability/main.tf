data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "lambda_assume" {
  statement {
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
    actions = ["sts:AssumeRole"]
  }
}

resource "aws_iam_role" "api_role" {
  name               = "${var.name_prefix}-api-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

# CloudWatch Logs permissions scoped to this project's Lambda log groups
data "aws_iam_policy_document" "logs_access" {
  statement {
    sid    = "LambdaLogGroupWrite"
    effect = "Allow"
    actions = [
      "logs:CreateLogGroup",
      "logs:CreateLogStream",
      "logs:PutLogEvents"
    ]
    resources = [
      "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:/aws/lambda/${var.name_prefix}-*",
      "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:/aws/lambda/${var.name_prefix}-*:*"
    ]
  }
}

resource "aws_iam_role_policy" "logs_access" {
  name   = "${var.name_prefix}-logs-policy"
  role   = aws_iam_role.api_role.id
  policy = data.aws_iam_policy_document.logs_access.json
}

# SSM Parameter Store Standard SecureString access (free up to 10,000 params)
data "aws_iam_policy_document" "ssm_access" {
  statement {
    sid    = "ScopedSsmParameterRead"
    effect = "Allow"
    actions = [
      "ssm:GetParameter",
      "ssm:GetParameters",
      "ssm:GetParametersByPath"
    ]
    resources = [
      "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter${trim(var.ssm_param_prefix, "/") == "" ? "" : "/${trim(var.ssm_param_prefix, "/")}"}/*"
    ]
  }

  statement {
    sid    = "DecryptSsmSecureStrings"
    effect = "Allow"
    actions = [
      "kms:Decrypt"
    ]
    resources = [
      "arn:aws:kms:${var.aws_region}:${data.aws_caller_identity.current.account_id}:alias/aws/ssm"
    ]
  }
}

resource "aws_iam_role_policy" "ssm_access" {
  name   = "${var.name_prefix}-ssm-policy"
  role   = aws_iam_role.api_role.id
  policy = data.aws_iam_policy_document.ssm_access.json
}

data "aws_iam_policy_document" "s3_access" {
  statement {
    sid    = "ScopedLegalDocsBucketAccess"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:DeleteObject",
      "s3:ListBucket"
    ]
    resources = [
      var.s3_bucket_arn,
      "${var.s3_bucket_arn}/*"
    ]
  }
}

resource "aws_iam_role_policy" "s3_access" {
  name   = "${var.name_prefix}-s3-policy"
  role   = aws_iam_role.api_role.id
  policy = data.aws_iam_policy_document.s3_access.json
}

data "aws_iam_policy_document" "bedrock_access" {
  count = var.enable_bedrock_iam ? 1 : 0

  statement {
    sid    = "ScopedBedrockInvoke"
    effect = "Allow"
    actions = [
      "bedrock:InvokeModel",
      "bedrock:InvokeModelWithResponseStream"
    ]
    resources = var.bedrock_model_arns
  }
}

resource "aws_iam_role_policy" "bedrock_access" {
  count  = var.enable_bedrock_iam ? 1 : 0
  name   = "${var.name_prefix}-bedrock-policy"
  role   = aws_iam_role.api_role.id
  policy = data.aws_iam_policy_document.bedrock_access[0].json
}

resource "aws_cloudwatch_log_group" "api_logs" {
  name              = "/aws/lambda/${var.name_prefix}-api"
  retention_in_days = var.log_retention_days
}

resource "aws_budgets_budget" "monthly_guard" {
  count        = var.enable_budget_alarm && length(var.budget_alert_emails) > 0 ? 1 : 0
  name         = "${var.name_prefix}-monthly-budget"
  budget_type  = "COST"
  limit_amount = var.monthly_budget_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = var.budget_alert_emails
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = var.budget_alert_emails
  }
}
