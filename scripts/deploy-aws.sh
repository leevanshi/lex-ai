#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-ap-south-1}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TF_DIR="$REPO_ROOT/infra/terraform"
FRONTEND_DIR="$REPO_ROOT/dist-aws/frontend"

command -v node >/dev/null || { echo "Missing node"; exit 1; }
command -v aws >/dev/null || { echo "Missing aws CLI"; exit 1; }
command -v terraform >/dev/null || { echo "Missing terraform"; exit 1; }

echo "Verifying AWS credentials..."
aws sts get-caller-identity --region "$REGION" >/dev/null

echo "Building AWS Lambda ZIPs and frontend SPA..."
(cd "$REPO_ROOT" && node scripts/build-aws.mjs)

if [[ ! -f "$TF_DIR/terraform.tfvars" ]]; then
  echo "Missing $TF_DIR/terraform.tfvars"
  echo "Copy infra/terraform/terraform.tfvars.aws-credits.example to infra/terraform/terraform.tfvars first."
  exit 1
fi

echo "Applying Terraform infrastructure..."
(cd "$TF_DIR" && terraform init && terraform validate && terraform apply)

SPA_BUCKET="$(cd "$TF_DIR" && terraform output -raw frontend_bucket_name)"
CF_ID="$(cd "$TF_DIR" && terraform output -raw cloudfront_distribution_id)"
APP_URL="$(cd "$TF_DIR" && terraform output -raw app_url)"
API_ENDPOINT="$(cd "$TF_DIR" && terraform output -raw api_endpoint)"
SSM_PREFIX="$(cd "$TF_DIR" && terraform output -raw ssm_param_prefix)"

echo "Uploading SPA to s3://$SPA_BUCKET ..."
aws s3 sync "$FRONTEND_DIR" "s3://$SPA_BUCKET" \
  --region "$REGION" \
  --delete \
  --exclude "index.html" \
  --cache-control "public, max-age=31536000, immutable"

aws s3 cp "$FRONTEND_DIR/index.html" "s3://$SPA_BUCKET/index.html" \
  --region "$REGION" \
  --cache-control "no-cache, no-store, must-revalidate" \
  --content-type "text/html; charset=utf-8"

echo "Invalidating CloudFront distribution $CF_ID ..."
aws cloudfront create-invalidation --distribution-id "$CF_ID" --paths "/*" --region "$REGION" >/dev/null

echo ""
echo "=== Lex-AI Deployed to AWS ==="
echo "App URL (SPA + /api/*): $APP_URL"
echo "Direct API Endpoint:    $API_ENDPOINT"
echo "SSM Secrets Prefix:     $SSM_PREFIX"
echo ""
echo "Next steps (one-time):"
echo "1. Store secrets (DATABASE_URL, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, GEMINI_API_KEY, etc.) in SSM under $SSM_PREFIX/<KEY> as Standard SecureString."
echo "2. Set frontend_url = \"$APP_URL\" in infra/terraform/terraform.tfvars and re-run terraform apply for strict CORS."
echo "3. Add $APP_URL to Clerk Dashboard -> Allowed Origins."
echo "4. Verify: curl $APP_URL/api/health"
