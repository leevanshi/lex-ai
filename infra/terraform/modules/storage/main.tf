resource "aws_s3_bucket" "legal_docs" {
  bucket = var.bucket_name
}

resource "aws_s3_bucket_public_access_block" "legal_docs" {
  bucket = aws_s3_bucket.legal_docs.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "legal_docs" {
  bucket = aws_s3_bucket.legal_docs.id

  versioning_configuration {
    status = "Enabled"
  }
}

# SSE-S3 (AES256) avoids KMS CMK monthly & API request fees
resource "aws_s3_bucket_server_side_encryption_configuration" "legal_docs" {
  bucket = aws_s3_bucket.legal_docs.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_cors_configuration" "legal_docs" {
  bucket = aws_s3_bucket.legal_docs.id

  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["PUT", "GET", "HEAD"]
    allowed_origins = var.allowed_origins
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "legal_docs" {
  bucket = aws_s3_bucket.legal_docs.id

  rule {
    id     = "expire-temporary-uploads"
    status = "Enabled"

    filter {
      prefix = "tmp/"
    }

    expiration {
      days = 7
    }
  }

  rule {
    id     = "cleanup-noncurrent-versions"
    status = "Enabled"

    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}
