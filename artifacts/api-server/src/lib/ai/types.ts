import { randomUUID } from "crypto";

export interface AIProviderOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  userPrompt: string;
}

export interface AIProviderResponse {
  content: string;
  requestId: string;
  tokensUsed?: number;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
}

export interface AIProvider {
  providerName: string;
  generateAnswer(options: AIProviderOptions): Promise<AIProviderResponse>;
  generateEmbedding(text: string): Promise<number[]>;
  healthCheck(): Promise<boolean>;
  streamAnswer?(options: AIProviderOptions): AsyncGenerator<string, void, unknown>;
}

export const AIErrorType = {
  RATE_LIMIT: "RATE_LIMIT",
  TIMEOUT: "TIMEOUT",
  INVALID_REQUEST: "INVALID_REQUEST",
  UNAUTHORIZED: "UNAUTHORIZED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  UNKNOWN: "UNKNOWN",
} as const;

export type AIErrorType = (typeof AIErrorType)[keyof typeof AIErrorType];

export class AIError extends Error {
  public type: AIErrorType;
  public retryable: boolean;
  public retryAfterMs?: number;
  public requestId: string;

  constructor(
    type: AIErrorType,
    message: string,
    retryable: boolean,
    retryAfterMs?: number,
    requestId?: string
  ) {
    super(message);
    this.name = "AIError";
    this.type = type;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
    this.requestId = requestId || randomUUID();
  }
}
