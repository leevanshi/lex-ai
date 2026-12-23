import crypto from "crypto";
import OpenAI from "openai";
import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { config } from "../config";
import { logger } from "../logger";
import { AIError, AIErrorType } from "./types";
import { normalizeVectorDimensions, TARGET_EMBEDDING_DIMENSIONS } from "./vectorMath";

export { normalizeVectorDimensions, TARGET_EMBEDDING_DIMENSIONS };
export const EMBEDDING_VERSION = "v1";

export interface EmbeddingResult {
  vector: number[];
  model: string;
  nativeDimensions: number;
  dimensions: number;
  version: string;
  provider: string;
}

export interface EmbeddingProvider {
  readonly providerName: string;
  readonly modelName: string;
  readonly nativeDimensions: number;
  readonly version: string;
  embedText(text: string): Promise<number[]>;
  embedBatch?(texts: string[]): Promise<number[][]>;
  healthCheck(): Promise<boolean>;
}

function assertValidEmbeddingVector(vector: number[], provider: string, reqId: string): number[] {
  if (!Array.isArray(vector) || vector.length !== TARGET_EMBEDDING_DIMENSIONS) {
    throw new AIError(
      AIErrorType.INTERNAL_ERROR,
      `${provider} returned invalid embedding dimension (${Array.isArray(vector) ? vector.length : "non-array"}, expected ${TARGET_EMBEDDING_DIMENSIONS})`,
      false,
      undefined,
      reqId
    );
  }

  let normSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const val = vector[i];
    if (!Number.isFinite(val)) {
      throw new AIError(
        AIErrorType.INTERNAL_ERROR,
        `${provider} returned non-finite embedding value at index ${i}`,
        false,
        undefined,
        reqId
      );
    }
    normSq += val * val;
  }

  if (normSq === 0) {
    throw new AIError(
      AIErrorType.INTERNAL_ERROR,
      `${provider} returned an all-zero embedding vector`,
      false,
      undefined,
      reqId
    );
  }

  return vector;
}

class GeminiEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "gemini";
  public readonly modelName: string;
  public readonly nativeDimensions: number;
  public readonly version = EMBEDDING_VERSION;
  private readonly baseUrl = config.GEMINI_API_BASE_URL.replace(/\/+$/, "");

  constructor(modelName = config.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001") {
    this.modelName = modelName;
    this.nativeDimensions = modelName.startsWith("gemini-embedding-")
      ? TARGET_EMBEDDING_DIMENSIONS
      : 768;
  }

  async healthCheck(): Promise<boolean> {
    return Boolean(config.GEMINI_API_KEY);
  }

  async embedText(text: string): Promise<number[]> {
    const reqId = crypto.randomUUID();
    const apiKey = config.GEMINI_API_KEY;
    if (!apiKey) {
      throw new AIError(AIErrorType.UNAUTHORIZED, "GEMINI_API_KEY is not configured", false, undefined, reqId);
    }

    try {
      const url = `${this.baseUrl}/models/${encodeURIComponent(this.modelName)}:embedContent?key=${encodeURIComponent(apiKey)}`;
      const bodyPayload: Record<string, any> = {
        content: { parts: [{ text }] },
      };
      if (this.modelName.startsWith("gemini-embedding-")) {
        bodyPayload.outputDimensionality = TARGET_EMBEDDING_DIMENSIONS;
      }

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify(bodyPayload),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        if (response.status === 429) {
          throw new AIError(AIErrorType.RATE_LIMIT, "Gemini embedding rate limit exceeded", true, 5000, reqId);
        }
        if (response.status === 401 || response.status === 403) {
          throw new AIError(AIErrorType.UNAUTHORIZED, "Gemini embedding authentication failed", false, undefined, reqId);
        }
        if (response.status === 400 || response.status === 404) {
          throw new AIError(
            AIErrorType.INVALID_REQUEST,
            `Gemini embedding HTTP ${response.status} for model "${this.modelName}": ${errBody.slice(0, 200)}`,
            false,
            undefined,
            reqId
          );
        }
        throw new Error(`Gemini embedding HTTP ${response.status}`);
      }

      const data = (await response.json()) as { embedding?: { values?: number[] } };
      if (!Array.isArray(data.embedding?.values)) {
        throw new Error("Gemini returned invalid embedding vector");
      }
      return assertValidEmbeddingVector(
        normalizeVectorDimensions(data.embedding.values),
        "gemini",
        reqId
      );
    } catch (error: any) {
      if (error instanceof AIError) throw error;
      throw new AIError(
        AIErrorType.INTERNAL_ERROR,
        `Gemini embedding error: ${error?.message || error}`,
        true,
        2000,
        reqId
      );
    }
  }
}

class OpenAIEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "openai";
  public readonly modelName: string;
  public readonly nativeDimensions = 1536;
  public readonly version = EMBEDDING_VERSION;
  private client: OpenAI;

  constructor(modelName = config.EMBEDDING_MODEL || "text-embedding-3-small") {
    this.modelName = modelName;
    this.client = new OpenAI({
      apiKey: config.OPENAI_API_KEY || "MISSING",
      timeout: 30000,
      maxRetries: 1,
    });
  }

  async healthCheck(): Promise<boolean> {
    if (!config.OPENAI_API_KEY) return false;
    try {
      await this.client.models.list({ timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  }

  async embedText(text: string): Promise<number[]> {
    const reqId = crypto.randomUUID();
    try {
      const response = await this.client.embeddings.create(
        {
          model: this.modelName,
          input: text,
        },
        { timeout: 30000 }
      );
      return normalizeVectorDimensions(response.data[0].embedding);
    } catch (error: any) {
      if (error?.status === 429) {
        throw new AIError(AIErrorType.RATE_LIMIT, "OpenAI embedding rate limit exceeded", true, 5000, reqId);
      }
      if (error?.status === 401 || error?.status === 403) {
        throw new AIError(AIErrorType.UNAUTHORIZED, "OpenAI embedding auth failed", false, undefined, reqId);
      }
      throw new AIError(
        AIErrorType.INTERNAL_ERROR,
        `OpenAI embedding error: ${error?.message || error}`,
        true,
        2000,
        reqId
      );
    }
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const reqId = crypto.randomUUID();
    try {
      const response = await this.client.embeddings.create(
        {
          model: this.modelName,
          input: texts,
        },
        { timeout: 30000 }
      );
      return response.data.map((d) => normalizeVectorDimensions(d.embedding));
    } catch (error: any) {
      if (error?.status === 429) {
        throw new AIError(AIErrorType.RATE_LIMIT, "OpenAI embedding rate limit exceeded", true, 5000, reqId);
      }
      throw new AIError(
        AIErrorType.INTERNAL_ERROR,
        `OpenAI batch embedding error: ${error?.message || error}`,
        true,
        2000,
        reqId
      );
    }
  }
}

class BedrockEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "bedrock";
  public readonly modelName: string;
  public readonly nativeDimensions = 1536;
  public readonly version = EMBEDDING_VERSION;
  private client: BedrockRuntimeClient;

  constructor(modelName = config.AWS_BEDROCK_EMBEDDING_MODEL_ID) {
    this.modelName = modelName;
    this.client = new BedrockRuntimeClient({ region: config.AWS_REGION });
  }

  async healthCheck(): Promise<boolean> {
    return Boolean(config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY);
  }

  async embedText(text: string): Promise<number[]> {
    const reqId = crypto.randomUUID();
    const isTitanV2 = this.modelName.includes("titan-embed-text-v2");
    const bodyPayload = isTitanV2
      ? { inputText: text, dimensions: 1024, normalize: true }
      : { inputText: text };
    try {
      const command = new InvokeModelCommand({
        modelId: this.modelName,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(bodyPayload),
      });
      const response = await this.client.send(command, {
        abortSignal: AbortSignal.timeout(30000),
      });
      const body = JSON.parse(new TextDecoder().decode(response.body));
      return normalizeVectorDimensions(body.embedding);
    } catch (error: any) {
      if (error?.name === "ThrottlingException") {
        throw new AIError(AIErrorType.RATE_LIMIT, "Bedrock embedding throttled", true, 5000, reqId);
      }
      if (error?.name === "AccessDeniedException") {
        throw new AIError(AIErrorType.UNAUTHORIZED, "Bedrock embedding access denied", false, undefined, reqId);
      }
      throw new AIError(
        AIErrorType.INTERNAL_ERROR,
        `Bedrock embedding error: ${error?.message || error}`,
        true,
        2000,
        reqId
      );
    }
  }
}

class OllamaEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "ollama";
  public readonly modelName: string;
  public readonly nativeDimensions = 768;
  public readonly version = EMBEDDING_VERSION;
  private baseUrl: string;

  constructor(modelName = config.OLLAMA_EMBEDDING_MODEL) {
    this.modelName = modelName;
    this.baseUrl = config.OLLAMA_BASE_URL.replace(/\/$/, "");
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(2000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async embedText(text: string): Promise<number[]> {
    const reqId = crypto.randomUUID();
    try {
      const response = await fetch(`${this.baseUrl}/api/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ model: this.modelName, prompt: text }),
      });
      if (!response.ok) {
        throw new Error(`Ollama HTTP error: ${response.status}`);
      }
      const data = (await response.json()) as { embedding?: number[] };
      if (!Array.isArray(data.embedding)) {
        throw new Error("Ollama returned invalid embedding vector");
      }
      return normalizeVectorDimensions(data.embedding);
    } catch (error: any) {
      throw new AIError(
        AIErrorType.TIMEOUT,
        `Ollama embedding error: ${error?.message || error}`,
        true,
        2000,
        reqId
      );
    }
  }
}

export class DemoEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "demo";
  public readonly modelName = "demo-hash-1536";
  public readonly nativeDimensions = TARGET_EMBEDDING_DIMENSIONS;
  public readonly version = EMBEDDING_VERSION;

  async healthCheck(): Promise<boolean> {
    return true;
  }

  async embedText(text: string): Promise<number[]> {
    // Deterministic token-hashed unit vector so demo cosine similarity is reproducible
    const vec = new Array<number>(TARGET_EMBEDDING_DIMENSIONS).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 2);

    if (tokens.length === 0) {
      vec[0] = 1;
      return vec;
    }

    for (const token of tokens) {
      const hash = crypto.createHash("sha256").update(token).digest();
      const idx1 = hash.readUInt16BE(0) % TARGET_EMBEDDING_DIMENSIONS;
      const idx2 = hash.readUInt16BE(2) % TARGET_EMBEDDING_DIMENSIONS;
      vec[idx1] += 1;
      vec[idx2] += 0.5;
    }

    let normSq = 0;
    for (const v of vec) normSq += v * v;
    const norm = Math.sqrt(normSq) || 1;
    return vec.map((v) => v / norm);
  }
}

export class EmbeddingService {
  private static instance: EmbeddingService;
  private primaryProvider: EmbeddingProvider;
  private fallbackProvider: EmbeddingProvider | null = null;
  private demoProvider = new DemoEmbeddingProvider();

  private constructor() {
    this.primaryProvider = this.createProvider(config.EMBEDDING_PROVIDER);

    const isLocalOllama = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(
      config.OLLAMA_BASE_URL || "",
    );
    const allowOllamaFallback =
      Boolean(config.OLLAMA_BASE_URL) &&
      (config.NODE_ENV !== "production" || !isLocalOllama);

    if (config.EMBEDDING_PROVIDER !== "gemini" && config.GEMINI_API_KEY) {
      this.fallbackProvider = new GeminiEmbeddingProvider();
    } else if (config.EMBEDDING_PROVIDER !== "openai" && config.OPENAI_API_KEY) {
      this.fallbackProvider = new OpenAIEmbeddingProvider();
    } else if (config.EMBEDDING_PROVIDER !== "ollama" && allowOllamaFallback) {
      this.fallbackProvider = new OllamaEmbeddingProvider();
    }
  }

  private createProvider(type: string): EmbeddingProvider {
    switch (type.toLowerCase()) {
      case "gemini":
        return new GeminiEmbeddingProvider();
      case "openai":
        return new OpenAIEmbeddingProvider();
      case "bedrock":
        return new BedrockEmbeddingProvider();
      case "ollama":
        return new OllamaEmbeddingProvider();
      case "demo":
      default:
        return new DemoEmbeddingProvider();
    }
  }

  static getInstance(): EmbeddingService {
    if (!EmbeddingService.instance) {
      EmbeddingService.instance = new EmbeddingService();
    }
    return EmbeddingService.instance;
  }

  public getActiveMetadata(): {
    provider: string;
    model: string;
    nativeDimensions: number;
    dimensions: number;
    version: string;
  } {
    return {
      provider: this.primaryProvider.providerName,
      model: this.primaryProvider.modelName,
      nativeDimensions: this.primaryProvider.nativeDimensions,
      dimensions: TARGET_EMBEDDING_DIMENSIONS,
      version: this.primaryProvider.version,
    };
  }

  public async embedWithMetadata(text: string): Promise<EmbeddingResult> {
    if (this.primaryProvider.providerName === "demo") {
      const demoVector = await this.demoProvider.embedText(text);
      return {
        vector: demoVector,
        model: this.demoProvider.modelName,
        nativeDimensions: this.demoProvider.nativeDimensions,
        dimensions: demoVector.length,
        version: this.demoProvider.version,
        provider: this.demoProvider.providerName,
      };
    }

    const maxRetries = 2;
    let attempt = 0;
    let lastError: any = null;

    while (attempt <= maxRetries) {
      try {
        const vector = await this.primaryProvider.embedText(text);
        assertValidEmbeddingVector(vector, this.primaryProvider.providerName, "primary");
        return {
          vector,
          model: this.primaryProvider.modelName,
          nativeDimensions: this.primaryProvider.nativeDimensions,
          dimensions: vector.length,
          version: this.primaryProvider.version,
          provider: this.primaryProvider.providerName,
        };
      } catch (error: any) {
        lastError = error;
        const retryable = error instanceof AIError ? error.retryable : false;
        logger.warn(
          { provider: this.primaryProvider.providerName, attempt, err: error?.message },
          "Embedding primary provider failed"
        );
        if (!retryable || attempt === maxRetries) {
          break;
        }
        const delay = error instanceof AIError && error.retryAfterMs ? error.retryAfterMs : Math.pow(2, attempt) * 1000;
        await new Promise((r) => setTimeout(r, delay));
        attempt++;
      }
    }

    if (this.fallbackProvider) {
      try {
        const vector = await this.fallbackProvider.embedText(text);
        assertValidEmbeddingVector(vector, this.fallbackProvider.providerName, "fallback");
        return {
          vector,
          model: this.fallbackProvider.modelName,
          nativeDimensions: this.fallbackProvider.nativeDimensions,
          dimensions: vector.length,
          version: this.fallbackProvider.version,
          provider: this.fallbackProvider.providerName,
        };
      } catch (fallbackErr: any) {
        lastError = fallbackErr;
        logger.warn({ err: fallbackErr?.message }, "Embedding fallback provider failed");
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new AIError(
          AIErrorType.INTERNAL_ERROR,
          `All embedding providers failed (${this.primaryProvider.providerName})`,
          false
        );
  }

  public async generateEmbedding(text: string): Promise<number[]> {
    const res = await this.embedWithMetadata(text);
    return res.vector;
  }
}

export const embeddingService = EmbeddingService.getInstance();
