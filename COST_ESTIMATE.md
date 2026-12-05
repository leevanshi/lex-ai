# Lex-AI — ₹0 Free Hosting Cost & Risk Estimate (`COST_ESTIMATE.md`)

> **Target Monthly Cost**: **₹0 ($0.00)**  
> **Scope**: Evaluates every service in the Lex-AI free-hosting architecture vs. optional future AWS services (`ap-south-1`), explicitly verifying free-tier allowances, credit card requirements, automatic billing risks, exhaustion behavior, and zero-card alternatives.

---

## 1. Service-by-Service Cost & Billing Matrix

| Component | Service | Tier Type | Free-Tier Allowance | Key Usage Limitations | Credit Card Required? | Automatic Billing Possible? | What Happens When Free Limit Is Exhausted? | ₹0 Zero-Card Alternative |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Frontend** | **Vercel Hobby** | Permanently Free (Non-Commercial) | 100 GB Fast Data Transfer/mo, 1M CDN requests/mo, 100 deploys/day, 1 dev seat | **Personal/non-commercial use only**; 1 concurrent build; 1-hr runtime logs | **No** | **No** (hard caps) | Deployments/traffic are paused or throttled until monthly reset | **Cloudflare Pages** (unlimited bandwidth, no card) or **GitHub Pages** |
| **Backend API** | **Render Free Web Service** | Permanently Free (Hard Capped) | 750 instance hrs/mo, 512 MB RAM, 0.1 CPU, 5 GB workspace bandwidth/mo | **Spins down after 15 min idle** (~50–60s cold start); **ephemeral filesystem** (no local persistence) | **No** (unless card added) | **No** (unless card added) | Service is suspended until next month; zero charge if no card | **Koyeb Free** / **Fly.io** (card may be asked) / **Oracle Always Free VM** |
| **Database & Vector Search** | **Neon Serverless PostgreSQL + `pgvector`** | Permanently Free (Hard Capped) | 1 GB storage/project, 100 CU-hours/mo (up to 2 CU), 5 GB egress/mo, 100 projects | Auto-suspends compute after 5 min idle; 1536-dim vectors consume ~6 KB/chunk + HNSW index | **No** | **No** | Writes blocked (>1 GB) or compute suspended (>100 CU-hrs) until reset | **Supabase Free PostgreSQL** (500 MB, pauses after 7 days idle) |
| **Authentication** | **Clerk Free** | Permanently Free | 10,000 Monthly Active Users (MAUs), hosted Sign-In/Sign-Up, JWT sessions | Limited custom roles/SAML/advanced MFA | **No** | **No** | Sign-ins blocked beyond MAU cap unless upgraded | **Supabase Auth** or **Auth.js** |
| **File Storage (Option A — Default)** | **In-Memory Extraction → Neon Text + Chunks (`STORAGE_PROVIDER=none`)** | Permanently Free | Uses Neon 1 GB DB storage for extracted text, chunks & vectors | Raw original PDF/DOCX binary is not retained after extraction | **No** | **No** | Covered by Neon 1 GB storage cap | Default zero-card configuration |
| **File Storage (Option B — Optional)** | **Cloudflare R2** | Always-Free Usage Allowance | 10 GB-month storage, 1M Class A ops, 10M Class B ops, **$0 egress** | Metered service (not hard-capped) | **YES (Card Required)** | **YES** (overages billed automatically) | **Continues serving and bills card** (~$0.015/GB-mo, $4.50/M Class A) | **Option A (`STORAGE_PROVIDER=none`)** or **Supabase Storage Free** (1 GB, no card) |
| **LLM Inference (Primary Free)** | **Google Gemini API (AI Studio Free Tier)** | Permanently Free (Rate-Limited) | Gemini Flash / Flash-Lite & `text-embedding-004` at $0 within RPM/TPM/RPD caps | **Strict RPM/TPM/RPD caps**; **Free-tier prompts/outputs may be reviewed/used by Google** (warn users on confidential docs!) | **No** | **No** (until billing account linked) | Returns HTTP `429` rate-limit error (Lex-AI falls back to Groq/Ollama/Demo) | **Groq Free Tier** or **Local Ollama** |
| **LLM Inference (Secondary Free)** | **Groq API Free Tier** | Permanently Free (Rate-Limited) | Llama 3.3 70B / Llama 3.1 8B (~30 RPM, ~1,000 RPD, org-level TPD caps) | Strict per-minute & daily token caps; **no embedding API** | **No** | **No** | Returns HTTP `429` (Lex-AI falls back to Gemini/Demo) | **Google Gemini Free** or **Local Ollama** |
| **LLM & Embeddings (Offline)** | **Ollama (`ollama`) / `DemoProvider`** | Permanently Free | Unlimited on your local hardware / offline deterministic fallback | Requires local CPU/GPU for Ollama; Demo returns simulated text | **No** | **No** | N/A | Always available at ₹0 |
| **Future AWS Migration (Optional)** | **Amazon Bedrock, S3, Textract, Lambda, RDS** | **Mixed / Paid** | S3/Lambda/SQS/CloudWatch have free tiers (12-mo or Always Free); **Bedrock has NO free tier** (only temporary new-account credits) | **Bedrock bills per token from token #1**; Textract free tier ends after **3 months** (1,000 pages/mo) | **YES (AWS Account)** | **YES** | Automatic pay-as-you-go billing on AWS card | Stay on **Render + Vercel + Neon + Gemini/Groq** until funded |

---

## 2. Classification of Free Tiers

1. **Permanently Free Features (Hard-Capped, Zero Card)**:
   - Vercel Hobby (personal/non-commercial), Render Free web service (750 hrs/mo), Neon Free (`pgvector` + 1 GB + 100 CU-hrs/mo), Google AI Studio Free Tier, Groq Free Tier, Clerk Free (10K MAUs), Local Ollama, `STORAGE_PROVIDER=none`.
2. **Always-Free Metered Allowances (Card Required — Auto-Billing Risk!)**:
   - **Cloudflare R2** (10 GB free/mo, requires payment method; overages bill automatically).
   - **AWS CloudWatch / Lambda / SQS** (Always-Free monthly tiers, require AWS billing account).
3. **12-Month / 3-Month Limited Free Tiers**:
   - AWS S3 (5 GB, 12 mos), API Gateway HTTP API (1M/mo, 12 mos), RDS `db.t4g.micro` (750 hrs/mo, 12 mos), Amazon Textract (1,000 pages/mo, **3 months only**).
4. **Temporary Credits / Paid Services (Do Not Enable for ₹0)**:
   - **Amazon Bedrock** (no free tier; pay-per-token from first request unless using temporary new-account credits).
   - **OpenAI API** (pay-per-token; no recurring free tier).
   - **AWS Secrets Manager** ($0.40/secret/mo) and **NAT Gateway** (~$32.40/mo).

---

## 3. Recommended Zero-Cost Stack Configuration (Strict ₹0, Zero Card)

To guarantee **₹0/month with zero credit card on file**:
- **Frontend**: Vercel Hobby (`vercel.json`)
- **Backend**: Render Free (`render.yaml`, `plan: free`)
- **Database & Vector Store**: Neon Free PostgreSQL + `pgvector`
- **File Storage**: `STORAGE_PROVIDER=none` (extracts PDF/DOCX/TXT in-memory and persists cleaned text, chunks, and embeddings directly in Neon PostgreSQL — no R2/S3 card required)
- **LLM + Embeddings**: `AI_PROVIDER=gemini` (or `groq`) + `EMBEDDING_PROVIDER=gemini` (`text-embedding-004`, padded cleanly to 1536 dims) with automatic fallback to `DemoProvider`
- **Terraform (`infra/terraform/`)**: `enable_aws_resources = false` (zero AWS resources provisioned)
