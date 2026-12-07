import OpenAI from "openai";
import { randomUUID } from "crypto";
import { AIProvider, AIProviderOptions, AIProviderResponse, AIError, AIErrorType } from "../types";
import { config } from "../../config";
import { logger } from "../../logger";

/**
 * Groq API Provider (Free Tier compatible via OpenAI-compatible API).
 * Note: Groq serves fast open-source LLMs (Llama 3.3, Qwen) and does not provide embeddings;
 * embeddings are handled independently by EmbeddingService (e.g. Gemini or Demo).
 */
export class GroqProvider implements AIProvider {
  public providerName = "groq";
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: config.GROQ_API_KEY || "MISSING",
      baseURL: "https://api.groq.com/openai/v1",
      timeout: 30000,
      maxRetries: 1,
    });
  }

  async healthCheck(): Promise<boolean> {
    if (!config.GROQ_API_KEY) return false;
    try {
      await this.client.models.list({ timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  }

  async generateAnswer(options: AIProviderOptions): Promise<AIProviderResponse> {
    const reqId = randomUUID();
    if (!config.GROQ_API_KEY) {
      throw new AIError(AIErrorType.UNAUTHORIZED, "GROQ_API_KEY is not configured", false, undefined, reqId);
    }

    try {
      const response = await this.client.chat.completions.create(
        {
          model: options.model || config.GROQ_MODEL,
          messages: [
            ...(options.systemPrompt ? [{ role: "system" as const, content: options.systemPrompt }] : []),
            { role: "user" as const, content: options.userPrompt },
          ],
          max_tokens: options.maxTokens,
          temperature: options.temperature,
        },
        { timeout: 30000 },
      );

      return {
        content: response.choices[0]?.message?.content || "",
        requestId: reqId,
        tokensUsed: response.usage?.total_tokens,
      };
    } catch (error: any) {
      throw this.handleError(error, reqId);
    }
  }

  async *streamAnswer(options: AIProviderOptions): AsyncGenerator<string, void, unknown> {
    const reqId = randomUUID();
    if (!config.GROQ_API_KEY) {
      throw new AIError(AIErrorType.UNAUTHORIZED, "GROQ_API_KEY is not configured", false, undefined, reqId);
    }

    try {
      const stream = await this.client.chat.completions.create(
        {
          model: options.model || config.GROQ_MODEL,
          messages: [
            ...(options.systemPrompt ? [{ role: "system" as const, content: options.systemPrompt }] : []),
            { role: "user" as const, content: options.userPrompt },
          ],
          max_tokens: options.maxTokens,
          temperature: options.temperature,
          stream: true,
        },
        { timeout: 30000 },
      );

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || "";
        if (delta) yield delta;
      }
    } catch (error: any) {
      throw this.handleError(error, reqId);
    }
  }

  async generateEmbedding(_text: string): Promise<number[]> {
    throw new AIError(
      AIErrorType.INVALID_REQUEST,
      "GroqProvider does not support embeddings; configure EMBEDDING_PROVIDER=gemini or demo",
      false,
      undefined,
      randomUUID(),
    );
  }

  private handleError(error: any, requestId: string): AIError {
    logger.error({ err: error?.message, requestId }, "GroqProvider error");
    if (error?.status === 429) {
      return new AIError(AIErrorType.RATE_LIMIT, "Groq free-tier rate limit exceeded", true, 5000, requestId);
    }
    if (error?.status === 401 || error?.status === 403) {
      return new AIError(AIErrorType.UNAUTHORIZED, "Groq authentication failed", false, undefined, requestId);
    }
    if (error?.status === 400) {
      return new AIError(AIErrorType.INVALID_REQUEST, `Groq invalid request: ${error?.message}`, false, undefined, requestId);
    }
    return new AIError(AIErrorType.INTERNAL_ERROR, `Groq internal error: ${error?.message}`, true, 2000, requestId);
  }
}
