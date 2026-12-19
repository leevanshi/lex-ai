output "api_function_name" {
  value = aws_lambda_function.api.function_name
}

output "api_function_arn" {
  value = aws_lambda_function.api.arn
}

output "api_endpoint" {
  value = aws_apigatewayv2_api.http_api.api_endpoint
}

output "api_domain_name" {
  value = replace(aws_apigatewayv2_api.http_api.api_endpoint, "https://", "")
}

output "http_api_id" {
  value = aws_apigatewayv2_api.http_api.id
}
