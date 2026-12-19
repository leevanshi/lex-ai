variable "bucket_name" {
  description = "Globally unique S3 bucket name for legal documents."
  type        = string
}

variable "allowed_origins" {
  description = "Allowed CORS origins for presigned S3 PUT/GET uploads."
  type        = list(string)
  default     = ["http://localhost:5173"]
}
