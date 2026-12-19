resource "aws_lambda_function" "api" {
  function_name = "${var.name_prefix}-api"
  role          = var.role_arn
  runtime       = "nodejs20.x"
  architectures = ["x86_64"]
  handler       = "lambda.handler"

  filename         = var.lambda_zip_path
  source_code_hash = filebase64sha256(var.lambda_zip_path)

  memory_size = var.lambda_memory_mb
  timeout     = var.lambda_timeout_seconds

  layers = var.ssm_extension_layer_arn != "" ? [var.ssm_extension_layer_arn] : []

  environment {
    variables = {
      NODE_ENV                       = "production"
      DB_POOL_MAX                    = "2"
      LOG_LEVEL                      = "info"
      AI_PROVIDER                    = var.ai_provider
      GEMINI_MODEL                   = var.gemini_model
      GEMINI_API_BASE_URL            = var.gemini_api_base_url
      GROQ_MODEL                     = var.groq_model
      EMBEDDING_PROVIDER             = var.embedding_provider
      GEMINI_EMBEDDING_MODEL         = var.gemini_embedding_model
      RERANKER_PROVIDER              = var.reranker_provider
      STORAGE_PROVIDER               = var.storage_provider
      AWS_S3_BUCKET_NAME             = var.s3_bucket_name
      AWS_S3_DOCUMENT_PREFIX         = "documents"
      AWS_BEDROCK_MODEL_ID           = var.bedrock_model_id
      AWS_BEDROCK_EMBEDDING_MODEL_ID = var.bedrock_embedding_model_id
      FRONTEND_URL                   = var.frontend_url
      SSM_PARAM_PREFIX               = var.ssm_param_prefix
      RATE_LIMIT_REQUESTS            = "100"
      RATE_LIMIT_WINDOW              = "900000"
      MAX_AI_REQUESTS_PER_USER       = "30"
    }
  }
}

resource "aws_apigatewayv2_api" "http_api" {
  name          = "${var.name_prefix}-http-api"
  protocol_type = "HTTP"
  description   = "Lex-AI serverless HTTP API v2 (lowest cost API Gateway tier)"
}

resource "aws_apigatewayv2_integration" "lambda" {
  api_id                 = aws_apigatewayv2_api.http_api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api.invoke_arn
  payload_format_version = "2.0"
  timeout_milliseconds   = 29000
}

resource "aws_apigatewayv2_route" "api_proxy" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "ANY /api/{proxy+}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "health" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "GET /health"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "healthz" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "GET /healthz"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.http_api.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    throttling_burst_limit = var.api_throttle_burst_limit
    throttling_rate_limit  = var.api_throttle_rate_limit
  }
}

resource "aws_lambda_permission" "allow_apigw" {
  statement_id  = "AllowExecutionFromAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http_api.execution_arn}/*/*"
}
