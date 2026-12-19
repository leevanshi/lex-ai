<#
.SYNOPSIS
  Uploads Lex-AI runtime secrets from local .env to AWS SSM Parameter Store (Standard SecureString, $0/mo).
.DESCRIPTION
  Never prints secret values. Only uploads keys that are present and non-empty in the env file.
#>
param(
  [string]$EnvFile = ".env",
  [string]$Prefix = "/lex-ai/prod",
  [string]$Region = "ap-south-1",
  [string]$Profile = ""
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
  throw "AWS CLI v2 is not installed. Install it from https://aws.amazon.com/cli/ and run 'aws configure'."
}

if (-not (Test-Path $EnvFile)) {
  throw "Environment file not found: $EnvFile"
}

$secretKeys = @(
  "DATABASE_URL",
  "CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "OPENAI_API_KEY",
  "COHERE_API_KEY"
)

$normalizedPrefix = $Prefix.TrimEnd("/")
$envMap = @{}

Get-Content $EnvFile | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith("#")) { return }
  $eqIdx = $line.IndexOf("=")
  if ($eqIdx -le 0) { return }
  $k = $line.Substring(0, $eqIdx).Trim()
  $v = $line.Substring($eqIdx + 1).Trim().Trim('"').Trim("'")
  $envMap[$k] = $v
}

$awsBaseArgs = @("--region", $Region)
if ($Profile) { $awsBaseArgs += @("--profile", $Profile) }

$uploaded = 0
foreach ($key in $secretKeys) {
  if (-not $envMap.ContainsKey($key)) { continue }
  $value = $envMap[$key]
  if (-not $value -or $value -like "*_...*" -or $value -eq "postgresql://postgres:postgres@localhost:5432/lexai") {
    Write-Host "SKIP $key (empty or local placeholder)" -ForegroundColor Yellow
    continue
  }

  $paramName = "$normalizedPrefix/$key"
  & aws ssm put-parameter @awsBaseArgs `
    --name $paramName `
    --type "SecureString" `
    --tier "Standard" `
    --value $value `
    --overwrite | Out-Null

  if ($LASTEXITCODE -ne 0) {
    throw "Failed to upload SSM parameter: $paramName"
  }

  Write-Host "OK   $paramName (SecureString uploaded)" -ForegroundColor Green
  $uploaded++
}

Write-Host "`nDone. Uploaded $uploaded secret(s) to SSM prefix '$normalizedPrefix' in $Region." -ForegroundColor Cyan
