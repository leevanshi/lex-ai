output "role_id" {
  value = aws_iam_role.api_role.id
}

output "role_arn" {
  value = aws_iam_role.api_role.arn
}

output "log_group_name" {
  value = aws_cloudwatch_log_group.api_logs.name
}
