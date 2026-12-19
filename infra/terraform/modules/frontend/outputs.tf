output "spa_bucket_name" {
  value = aws_s3_bucket.spa.id
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.spa.id
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.spa.domain_name
}

output "frontend_url" {
  value = "https://${aws_cloudfront_distribution.spa.domain_name}"
}
