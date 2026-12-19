resource "aws_cloudwatch_log_group" "worker_logs" {
  name              = "/aws/lambda/${var.name_prefix}-worker"
  retention_in_days = var.log_retention_days
}

resource "aws_sqs_queue" "dlq" {
  name                      = "${var.name_prefix}-ingestion-dlq"
  message_retention_seconds = 1209600 # 14 days
}

resource "aws_sqs_queue" "ingestion" {
  name                       = "${var.name_prefix}-ingestion"
  visibility_timeout_seconds = 180
  message_retention_seconds  = 345600 # 4 days

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = 3
  })
}

data "aws_iam_policy_document" "sqs_queue_policy" {
  statement {
    sid    = "AllowS3SendMessage"
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["s3.amazonaws.com"]
    }
    actions   = ["sqs:SendMessage"]
    resources = [aws_sqs_queue.ingestion.arn]

    condition {
      test     = "ArnEquals"
      variable = "aws:SourceArn"
      values   = [var.s3_bucket_arn]
    }
  }
}

resource "aws_sqs_queue_policy" "allow_s3" {
  queue_url = aws_sqs_queue.ingestion.id
  policy    = data.aws_iam_policy_document.sqs_queue_policy.json
}

data "aws_iam_policy_document" "worker_sqs_access" {
  statement {
    sid    = "ConsumeIngestionQueue"
    effect = "Allow"
    actions = [
      "sqs:ReceiveMessage",
      "sqs:DeleteMessage",
      "sqs:GetQueueAttributes",
      "sqs:ChangeMessageVisibility"
    ]
    resources = [aws_sqs_queue.ingestion.arn]
  }
}

resource "aws_iam_role_policy" "worker_sqs" {
  name   = "${var.name_prefix}-worker-sqs-policy"
  role   = var.role_id
  policy = data.aws_iam_policy_document.worker_sqs_access.json
}

resource "aws_lambda_function" "worker" {
  function_name = "${var.name_prefix}-worker"
  role          = var.role_arn
  runtime       = "nodejs20.x"
  architectures = ["x86_64"]
  handler       = "worker.handler"

  filename         = var.worker_zip_path
  source_code_hash = filebase64sha256(var.worker_zip_path)

  memory_size = 1024
  timeout     = 120

  layers = var.ssm_extension_layer_arn != "" ? [var.ssm_extension_layer_arn] : []

  environment {
    variables = {
      NODE_ENV               = "production"
      DB_POOL_MAX            = "2"
      LOG_LEVEL              = "info"
      AI_PROVIDER            = var.ai_provider
      EMBEDDING_PROVIDER     = var.embedding_provider
      GEMINI_MODEL           = var.gemini_model
      GEMINI_EMBEDDING_MODEL = var.gemini_embedding_model
      STORAGE_PROVIDER       = "s3"
      AWS_S3_BUCKET_NAME     = var.s3_bucket_name
      AWS_S3_DOCUMENT_PREFIX = "documents"
      SSM_PARAM_PREFIX       = var.ssm_param_prefix
    }
  }

  depends_on = [aws_cloudwatch_log_group.worker_logs]
}

resource "aws_lambda_event_source_mapping" "sqs_trigger" {
  event_source_arn        = aws_sqs_queue.ingestion.arn
  function_name           = aws_lambda_function.worker.arn
  batch_size              = 5
  function_response_types = ["ReportBatchItemFailures"]

  depends_on = [aws_iam_role_policy.worker_sqs]
}

resource "aws_s3_bucket_notification" "docs_uploaded" {
  bucket = var.s3_bucket_id

  queue {
    queue_arn     = aws_sqs_queue.ingestion.arn
    events        = ["s3:ObjectCreated:*"]
    filter_prefix = "documents/"
  }

  depends_on = [aws_sqs_queue_policy.allow_s3]
}
