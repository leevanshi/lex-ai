variable "name_prefix" {
  type = string
}

variable "bucket_name" {
  description = "Globally unique private S3 bucket name for the compiled React/Vite SPA."
  type        = string
}

variable "api_domain_name" {
  description = "API Gateway HTTP API v2 domain name (without https://)."
  type        = string
}

variable "price_class" {
  description = "CloudFront price class (PriceClass_200 includes India edge locations)."
  type        = string
  default     = "PriceClass_200"
}
