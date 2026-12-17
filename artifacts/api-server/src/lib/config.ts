import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(8080),
  
  // AI Provider (free options: gemini, groq, ollama, demo; paid: openai, bedrock)
  AI_PROVIDER: z.enum(["gemini", "groq", "openai", "bedrock", "local", "ollama", "demo"]).default("gemini"),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  GEMINI_API_BASE_URL: z.string().default("https://generativelanguage.googleapis.com/v1beta"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),
  
  // Embedding Configuration
  EMBEDDING_PROVIDER: z.enum(["gemini", "openai", "bedrock", "ollama", "demo"]).default("gemini"),
  EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),

  // Frontend & CORS
  FRONTEND_URL: z.string().default("http://localhost:5173"),

  // Retrieval Tuning
  RETRIEVAL_TOP_K: z.coerce.number().default(5),
  RETRIEVAL_VECTOR_WEIGHT: z.coerce.number().default(0.7),
  RETRIEVAL_KEYWORD_WEIGHT: z.coerce.number().default(0.3),
  RETRIEVAL_MIN_SIMILARITY: z.coerce.number().default(0.3),

  // Reranker Configuration
  RERANKER_PROVIDER: z.enum(["lexical", "cohere", "bedrock"]).default("lexical"),
  COHERE_API_KEY: z.string().optional(),
  COHERE_RERANK_MODEL: z.string().default("rerank-v3.5"),
  
  // AWS Configuration
  AWS_REGION: z.string().default("us-east-1"),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_EXECUTION_ENV: z.string().optional(),
  
  // Bedrock specific
  AWS_BEDROCK_MODEL_ID: z.string().default("anthropic.claude-3-sonnet-20240229-v1:0"),
  AWS_BEDROCK_EMBEDDING_MODEL_ID: z.string().default("amazon.titan-embed-text-v1"),
  
  // Storage (none = DB-only zero-card mode, r2 = Cloudflare R2, s3 = AWS S3)
  STORAGE_PROVIDER: z.enum(["none", "s3", "r2"]).default("none"),
  AWS_S3_BUCKET_NAME: z.string().optional(),
  AWS_S3_DOCUMENT_PREFIX: z.string().default("documents"),
  AWS_S3_ENDPOINT: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  
  // DB
  DATABASE_URL: z.string(),
  
  // Clerk Authentication
  CLERK_PUBLISHABLE_KEY: z.string(),
  CLERK_SECRET_KEY: z.string(),

  // Local AI Fallback (Ollama)
  OLLAMA_BASE_URL: z.string().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().default("llama3"),
  OLLAMA_EMBEDDING_MODEL: z.string().default("nomic-embed-text"),

  // Rate Limiting
  RATE_LIMIT_REQUESTS: z.coerce.number().default(100),
  RATE_LIMIT_WINDOW: z.coerce.number().default(15 * 60 * 1000), // 15 mins
  MAX_AI_REQUESTS_PER_USER: z.coerce.number().int().positive().default(30),

  LOG_LEVEL: z.string().default("info"),
});

export const config = envSchema.parse(process.env);
