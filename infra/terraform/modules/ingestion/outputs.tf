output "worker_function_name" {
  value = aws_lambda_function.worker.function_name
}

output "ingestion_queue_url" {
  value = aws_sqs_queue.ingestion.url
}

output "ingestion_dlq_url" {
  value = aws_sqs_queue.dlq.url
}
