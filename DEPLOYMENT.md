# Lex-AI — Free Hosting & Optional AWS Migration Deployment Guide (`DEPLOYMENT.md`)

This guide deploys **Lex-AI** at **₹0/month** with **no credit card required**, using **Neon Free PostgreSQL (`pgvector`) + Render Free + Vercel Hobby + Clerk Free + Google Gemini / Groq Free Tier**, while keeping **Terraform (`infra/terraform/`)** ready for future AWS migration (`ap-south-1`).

---

## 1. Architecture Overview

```mermaid
flowchart LR
    User["User Browser"] -->|HTTPS| Vercel["Vercel Hobby (React + Vite SPA)"]
    User <-->|Auth / JWT| Clerk["Clerk Free Auth"]
    Vercel -->|VITE_API_BASE_URL + Bearer JWT| Render["Render Free Web Service (Express 5 API)"]
    Render -->|TLS Pooled pg| Neon["Neon Free PostgreSQL + pgvector"]
    Render -->|Free Tier REST / SSE| Gemini["Google Gemini API (Chat + Embeddings)"]
    Render -->|Fallback Free Tier| Groq["Groq API (Llama 3.3 70B)"]
    Render -.->|"Optional (if card added)"| R2["Cloudflare R2 / AWS S3"]
```

---

## 2. Step-by-Step Free Deployment (₹0, Zero Credit Card)

### Step 1: Provision Neon Free PostgreSQL + `pgvector`
1. Create a free account at [neon.tech](https://neon.tech) (no credit card required).
2. Create a project (select region closest to India, e.g., **AWS Singapore `ap-southeast-1`** or Mumbai if available on your plan).
3. In the Neon SQL Editor, enable `pgvector`:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
4. Copy the **Pooled** or standard SSL connection string (`postgresql://...?sslmode=require`).
5. Push schema / run generated SQL migrations from your local machine:
   ```bash
   # Ensure DATABASE_URL is set in .env
   pnpm --filter @workspace/db run migrate
   # Or push schema directly:
   pnpm --filter @workspace/db run push
   ```
6. *(Optional)* Seed the authoritative Indian legal corpus into `legal_documents` and `legal_chunks`:
   ```bash
   pnpm run build
   pnpm run db:seed
   ```

### Step 2: Configure Clerk Authentication (Free Tier)
1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com) (no card required, up to 10,000 MAUs).
2. Copy:
   - `CLERK_PUBLISHABLE_KEY` (`pk_test_...` / `pk_live_...`)
   - `CLERK_SECRET_KEY` (`sk_test_...` / `sk_live_...`)
3. Add your Vercel domain to **Clerk Dashboard → Domains / Allowed Origins**.

### Step 3: Get Free AI API Keys (No Credit Card)
- **Google Gemini (Chat + Embeddings)**:
  1. Visit [aistudio.google.com](https://aistudio.google.com) and create an API key (`GEMINI_API_KEY`).
  2. **Important Privacy Note**: Google AI Studio Free Tier prompts/outputs may be reviewed by Google; display a notice before uploading confidential client contracts on the free tier.
- **Groq (Optional High-Speed Free Fallback LLM)**:
  1. Visit [console.groq.com](https://console.groq.com) and create an API key (`GROQ_API_KEY`).

### Step 4: Deploy Backend to Render Free
1. Push this repository to GitHub.
2. In Render Dashboard → **New → Blueprint** (uses root [`render.yaml`](render.yaml)) or **New Web Service**:
   - **Plan**: `Free`
   - **Region**: `Singapore` (closest free region to India)
   - **Build Command**:
     ```bash
     pnpm install --frozen-lockfile && pnpm run typecheck:libs && pnpm --filter @workspace/api-server run build
     ```
   - **Start Command**:
     ```bash
     node --dns-result-order=ipv4first --enable-source-maps artifacts/api-server/dist/index.mjs
     ```
   - **Health Check Path**: `/health`
3. Set these **Environment Variables** in Render (never commit secrets):
   - `NODE_ENV=production`
   - `PORT=8080`
   - `DATABASE_URL=<Neon SSL connection string>`
   - `DB_POOL_MAX=5`
   - `CLERK_PUBLISHABLE_KEY=<Clerk pk>`
   - `CLERK_SECRET_KEY=<Clerk sk>`
   - `FRONTEND_URL=https://<your-app>.vercel.app`
   - `AI_PROVIDER=gemini` (or `groq`)
   - `GEMINI_API_KEY=<your Gemini key>`
   - `GEMINI_MODEL=gemini-2.5-flash`
   - `GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta` *(set to `https://aiplatform.googleapis.com/v1/publishers/google` if your `AQ.*` key is bound to Vertex AI Express Mode)*
   - `GROQ_API_KEY=<optional Groq key>`
   - `GROQ_MODEL=llama-3.3-70b-versatile`
   - `EMBEDDING_PROVIDER=gemini`
   - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
   - `RERANKER_PROVIDER=lexical`
   - `STORAGE_PROVIDER=none`
   - `RATE_LIMIT_REQUESTS=100`
   - `RATE_LIMIT_WINDOW=900000`
   - `MAX_AI_REQUESTS_PER_USER=30`

### Step 5: Deploy Frontend to Vercel Hobby
1. In Vercel Dashboard → **Add New Project** → import your GitHub repository.
2. Root [`vercel.json`](vercel.json) automatically sets:
   - **Install Command**: `pnpm install --frozen-lockfile`
   - **Build Command**: `pnpm run typecheck:libs && pnpm --filter @workspace/lexai run build`
   - **Output Directory**: `artifacts/lexai/dist/public`
   - SPA fallback rewrites & security headers.
3. Add **Environment Variables** in Vercel:
   - `VITE_CLERK_PUBLISHABLE_KEY=<Clerk pk>`
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
4. Deploy and copy your final `https://<your-app>.vercel.app` domain back into Render's `FRONTEND_URL` and Clerk's allowed origins.

---

## 3. Free-Tier Limitations & Potential Hidden Costs

1. **Render Cold Starts**: Free services spin down after **15 minutes of inactivity**; the first request after idle takes ~45–60 seconds to wake up. Also, Render's local disk is **ephemeral** — do not store persistent files locally (`STORAGE_PROVIDER=none` stores extracted text & vectors directly in Neon).
2. **Neon 1 GB Storage Cap**: High-dimensional vectors (`1536` floats ≈ 6 KB/chunk + HNSW index) consume space quickly. Keep chunk sizes around 400–500 tokens and avoid storing raw binary PDFs inside Postgres.
3. **Cloudflare R2 Card Requirement**: R2 provides 10 GB free/mo with zero egress, **but requires a credit card on file** and bills overages automatically. Keep `STORAGE_PROVIDER=none` unless you explicitly opt in to R2/S3.
4. **Vercel Hobby Non-Commercial Policy**: Vercel Hobby is restricted to personal/non-commercial projects. Commercial SaaS launches require upgrading to Vercel Pro ($20/mo) or moving static hosting to Cloudflare Pages / S3+CloudFront.
5. **Gemini / Groq Rate Limits**: Free tiers cap RPM/RPD. Lex-AI automatically retries and falls back (`gemini` → `groq` → `ollama` → `demo`), and rate-limits `/api` via `express-rate-limit`.

---

## 4. Optional Future Migration to AWS (`infra/terraform/`)

When ready to migrate storage/compute/AI to AWS (`ap-south-1`):
1. Review [`infra/terraform/README.md`](infra/terraform/README.md) and [`COST_ESTIMATE.md`](COST_ESTIMATE.md).
2. Copy `infra/terraform/terraform.tfvars.example` to `terraform.tfvars` and set `enable_aws_resources = true` (and `enable_budget_alarm = true`).
3. Run `terraform init && terraform validate && terraform plan` locally, review every resource, and run `terraform apply` only after approving estimated AWS costs.
4. Switch `STORAGE_PROVIDER=s3` (and optionally `AI_PROVIDER=bedrock` after enabling Bedrock model access in the `ap-south-1` AWS Console).
