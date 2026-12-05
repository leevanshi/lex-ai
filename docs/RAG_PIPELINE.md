# Lex-AI — Retrieval-Augmented Generation (RAG) Pipeline (`RAG_PIPELINE.md`)

---

## 1. End-to-End RAG Architecture

```mermaid
flowchart LR
    Doc["Legal Document / Contract (PDF, DOCX, TXT)"] --> Validate["MIME + Extension + Magic-Byte Check"]
    Validate --> Store["Optional Object Store (none / R2 / S3 Presigned)"]
    Store --> Extract["Page-Aware Extraction (pdf-parse / mammoth; Textract if scanned PDF)"]
    Extract --> Chunk["LegalChunker (Act/Section/Subsection + Page Numbers)"]
    Chunk --> HashCheck{"Hash + Model Unchanged?"}
    HashCheck -->|Yes| Skip["Reuse Existing Vector"]
    HashCheck -->|No| Embed["EmbeddingService (Gemini / Titan v2 / OpenAI / Ollama / Demo)"]
    Skip --> PG[("PostgreSQL + pgvector (HNSW + GIN FTS)")]
    Embed --> PG

    Query["User Question"] --> QEmbed["Query Embedding"]
    QEmbed --> Hybrid["Hybrid Retrieval (pgvector Cosine + Postgres ts_rank_cd + RRF)"]
    PG --> Hybrid
    Hybrid --> Rerank["LegalReranker (Lexical / Cohere / Bedrock + Deduplication)"]
    Rerank --> Fence["prompts.ts (XML Fencing + Prompt-Injection Filter)"]
    Fence --> LLM["AIService (Gemini / Groq / Bedrock Converse / Ollama)"]
    LLM --> Cite["CitationService ([1]/[2] Validation + URL Sanitization)"]
    Cite --> Response["Grounded Answer + Verified Citation Cards + Page Numbers"]
```

---

## 2. Pipeline Stages & Module Mapping

1. **Upload & Validation (`lib/aws/s3Validation.ts`, `lib/aws/s3Service.ts`)**:
   - Validates extension (`.pdf`, `.docx`, `.doc`, `.txt`), MIME type, 10 MB size cap, and binary magic bytes (`%PDF-`, `PK\x03\x04`, OLE2, non-null UTF-8).
   - Supports direct presigned PUT/GET URLs (`POST /api/contracts/presign-upload`, `POST /api/contracts/confirm-upload`, `GET /api/contracts/:id/download-url`) when `STORAGE_PROVIDER=s3|r2`, or zero-card DB-backed mode (`STORAGE_PROVIDER=none`).
2. **Page-Aware Extraction & OCR Fallback (`lib/documentProcessor.ts`, `lib/documentPipeline.ts`)**:
   - Extracts PDF pages with `pdf-parse` `pagerender` hook, preserving `pageNumber` per page.
   - Detects sparse/scanned PDFs (`< 40` chars/page) and invokes **Amazon Textract** only when `STORAGE_PROVIDER=s3`.
3. **Legal-Aware Chunking (`lib/ingestion/legalChunker.ts`)**:
   - Parses `PART`, `CHAPTER`, `Section`, and `(1)` / `(a)` subsections/clauses for Indian Acts & Rules.
   - Enforces configurable `maxTokens` and `overlapTokens`, attaches contextual headers (`actName`, `jurisdiction`, `sourceUrl`), and preserves `pageNumber` for contracts.
4. **Decoupled Embeddings (`lib/ai/embeddings.ts`, `lib/ingestion/embedder.ts`)**:
   - Normalizes 768-dim (Gemini/Ollama) and 1024-dim (Titan v2) vectors to fixed 1536-dim `pgvector` via zero-padding (`normalizeVectorDimensions`), preserving exact cosine similarity.
   - Skips redundant embedding calls when `contentHash`, `embeddingModel`, and `embeddingVersion` match.
5. **Hybrid Retrieval & Reranking (`lib/retrieval.ts`, `lib/hybridFusion.ts`, `lib/reranker.ts`)**:
   - Combines `pgvector` `cosineDistance` and PostgreSQL `to_tsvector` / `ts_rank_cd` using Reciprocal Rank Fusion (`RRF`).
   - Supports metadata filters (`jurisdiction`, `documentType`, `court`, `actName`, `sectionNumber`, `effectiveAfter`, `version`) and user-scoped contract retrieval (`retrieveRelevantContractChunks`).
   - Deduplicates same-section chunks and generates concise chunk summaries.
6. **Grounded Generation & Citation Verification (`lib/prompts.ts`, `lib/citations.ts`)**:
   - Isolates retrieved context inside `<retrieved_legal_context>` / `<retrieved_contract_context>` and neutralizes injection payloads.
   - `CitationService` validates `[1]`, `[2]` references against retrieved chunks, strips out-of-range claims and unverified URLs, and returns structured `VerifiedCitation` objects.
   - Returns an explicit insufficient-evidence refusal when no chunks meet `RETRIEVAL_MIN_SIMILARITY`.
