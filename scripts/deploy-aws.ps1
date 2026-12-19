<#
.SYNOPSIS
  Deploys Lex-AI serverless stack to AWS (S3 + CloudFront + API Gateway HTTP API + Lambda).
.DESCRIPTION
  Runs build:aws, provisions/updates infra/terraform/, uploads frontend SPA to S3 with
  cache headers, invalidates CloudFront, and prints the live HTTPS URL.
#>
param(
  [string]$Region = "ap-south-1",
  [string]$Profile = "",
  [switch]$SkipBuild,
  [switch]$SkipTerraform,
  [switch]$AutoApprove
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$TfDir = Join-Path $RepoRoot "infra\terraform"
$TfVarsPath = Join-Path $TfDir "terraform.tfvars"
$FrontendDir = Join-Path $RepoRoot "dist-aws\frontend"

function Require-Command([string]$Name, [string]$Hint) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "'$Name' is not installed. $Hint"
  }
}

Require-Command "node" "Install Node.js 20+."
Require-Command "aws" "Install AWS CLI v2 from https://aws.amazon.com/cli/ and run 'aws configure'."
if (-not $SkipTerraform) {
  Require-Command "terraform" "Install Terraform >= 1.6 from https://developer.hashicorp.com/terraform/install."
}

$awsArgs = @("--region", $Region)
if ($Profile) {
  $env:AWS_PROFILE = $Profile
  $awsArgs += @("--profile", $Profile)
}

Write-Host "Verifying AWS credentials..." -ForegroundColor Cyan
& aws sts get-caller-identity @awsArgs | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "AWS credentials are not configured or expired. Run 'aws configure' (or pass -Profile)."
}

if (-not $SkipBuild) {
  Write-Host "`nBuilding AWS Lambda ZIPs and frontend SPA..." -ForegroundColor Cyan
  Push-Location $RepoRoot
  try {
    & node scripts/build-aws.mjs
    if ($LASTEXITCODE -ne 0) { throw "scripts/build-aws.mjs failed." }
  } finally {
    Pop-Location
  }
}

if (-not (Test-Path $TfVarsPath)) {
  throw "Missing $TfVarsPath. Copy infra/terraform/terraform.tfvars.aws-credits.example to infra/terraform/terraform.tfvars and fill in unique bucket names & email."
}

if (-not $SkipTerraform) {
  Write-Host "`nRunning Terraform init / validate / apply..." -ForegroundColor Cyan
  Push-Location $TfDir
  try {
    & terraform init
    if ($LASTEXITCODE -ne 0) { throw "terraform init failed." }

    & terraform validate
    if ($LASTEXITCODE -ne 0) { throw "terraform validate failed." }

    $applyArgs = @("apply")
    if ($AutoApprove) { $applyArgs += "-auto-approve" }
    & terraform @applyArgs
    if ($LASTEXITCODE -ne 0) { throw "terraform apply failed." }
  } finally {
    Pop-Location
  }
}

Push-Location $TfDir
try {
  $outputsJson = & terraform output -json
  if ($LASTEXITCODE -ne 0) { throw "Failed to read terraform outputs." }
  $outputs = $outputsJson | ConvertFrom-Json
} finally {
  Pop-Location
}

$spaBucket = $outputs.frontend_bucket_name.value
$cfId = $outputs.cloudfront_distribution_id.value
$appUrl = $outputs.app_url.value
$apiEndpoint = $outputs.api_endpoint.value
$ssmPrefix = $outputs.ssm_param_prefix.value

if (-not $spaBucket -or -not $cfId -or -not $appUrl) {
  throw "Terraform outputs missing frontend_bucket_name / cloudfront_distribution_id / app_url. Verify enable_aws_resources = true and enable_serverless_app = true."
}

Write-Host "`nUploading frontend SPA to s3://$spaBucket ..." -ForegroundColor Cyan
& aws s3 sync $FrontendDir "s3://$spaBucket" @awsArgs `
  --delete `
  --exclude "index.html" `
  --cache-control "public, max-age=31536000, immutable"
if ($LASTEXITCODE -ne 0) { throw "S3 asset sync failed." }

& aws s3 cp (Join-Path $FrontendDir "index.html") "s3://$spaBucket/index.html" @awsArgs `
  --cache-control "no-cache, no-store, must-revalidate" `
  --content-type "text/html; charset=utf-8"
if ($LASTEXITCODE -ne 0) { throw "S3 index.html upload failed." }

Write-Host "Creating CloudFront invalidation for $cfId ..." -ForegroundColor Cyan
& aws cloudfront create-invalidation --distribution-id $cfId --paths "/*" @awsArgs | Out-Null
if ($LASTEXITCODE -ne 0) { throw "CloudFront invalidation failed." }

Write-Host "`n=== Lex-AI Deployed to AWS ===" -ForegroundColor Green
Write-Host "App URL (SPA + /api/*): $appUrl"
Write-Host "Direct API Endpoint:    $apiEndpoint"
Write-Host "SSM Secrets Prefix:     $ssmPrefix"
Write-Host "`nNext steps (one-time):" -ForegroundColor Yellow
Write-Host "1. Upload secrets from .env to SSM:"
Write-Host "   ./scripts/set-aws-secrets.ps1 -Prefix `"$ssmPrefix`" -Region `"$Region`""
Write-Host "2. Set frontend_url = `"$appUrl`" in infra/terraform/terraform.tfvars and re-run terraform apply (strict CORS)."
Write-Host "3. Add $appUrl to Clerk Dashboard -> Domains / Allowed Origins."
Write-Host "4. Test health check: $appUrl/api/health"
