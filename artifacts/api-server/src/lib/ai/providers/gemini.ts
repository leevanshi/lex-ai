import { randomUUID } from "crypto";
import { AIProvider, AIProviderOptions, AIProviderResponse, AIError, AIErrorType } from "../types";
import { config } from "../../config";
import { logger } from "../../logger";

/**
 * Google Gemini API Provider (Google AI Studio Free Tier compatible).
 * Uses REST API directly with zero extra SDK dependencies.
 */
export class GeminiProvider implements AIProvider {
  public providerName = "gemini";
  private readonly baseUrl = config.GEMINI_API_BASE_URL.replace(/\/+$/, "");

  private getApiKey(reqId: string): string {
    const key = config.GEMINI_API_KEY;
    if (!key) {
      throw new AIError(
        AIErrorType.UNAUTHORIZED,
        "GEMINI_API_KEY is not configured",
        false,
        undefined,
        reqId,
      );
    }
    return key;
  }

  async healthCheck(): Promise<boolean> {
    if (!config.GEMINI_API_KEY) return false;
    try {
      const res = await fetch(
        `${this.baseUrl}/models?key=${encodeURIComponent(config.GEMINI_API_KEY)}`,
        { signal: AbortSignal.timeout(5000) },
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  async generateAnswer(options: AIProviderOptions): Promise<AIProviderResponse> {
    const reqId = randomUUID();
    const apiKey = this.getApiKey(reqId);
    const model = options.model || config.GEMINI_MODEL;

    const payload: Record<string, any> = {
      contents: [
        {
          role: "user",
          parts: [{ text: options.userPrompt }],
        },
      ],
      generationConfig: {
        ...(options.maxTokens ? { maxOutputTokens: options.maxTokens } : {}),
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      },
    };

    if (options.systemPrompt) {
      payload.systemInstruction = {
        parts: [{ text: options.systemPrompt }],
      };
    }

    try {
      const url = `${this.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw this.handleHttpError(response.status, errBody, reqId);
      }

      const data = (await response.json()) as any;
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p?.text || "")
          .join("") || "";
      const tokensUsed = data?.usageMetadata?.totalTokenCount;

      return {
        content: text,
        requestId: reqId,
        tokensUsed,
      };
    } catch (error: any) {
      if (error instanceof AIError) throw error;
      throw this.handleError(error, reqId);
    }
  }

  async *streamAnswer(options: AIProviderOptions): AsyncGenerator<string, void, unknown> {
    const reqId = randomUUID();
    const apiKey = this.getApiKey(reqId);
    const model = options.model || config.GEMINI_MODEL;

    const payload: Record<string, any> = {
      contents: [
        {
          role: "user",
          parts: [{ text: options.userPrompt }],
        },
      ],
      generationConfig: {
        ...(options.maxTokens ? { maxOutputTokens: options.maxTokens } : {}),
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      },
    };

    if (options.systemPrompt) {
      payload.systemInstruction = {
        parts: [{ text: options.systemPrompt }],
      };
    }

    const url = `${this.baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify(payload),
    });

    if (!response.ok || !response.body) {
      const errBody = await response.text().catch(() => "");
      throw this.handleHttpError(response.status, errBody, reqId);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const chunkText =
            parsed?.candidates?.[0]?.content?.parts
              ?.map((p: any) => p?.text || "")
              .join("") || "";
          if (chunkText) yield chunkText;
        } catch {
          // Ignore partial JSON frames
        }
      }
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const reqId = randomUUID();
    const apiKey = this.getApiKey(reqId);
    const model = config.GEMINI_EMBEDDING_MODEL;

    try {
      const url = `${this.baseUrl}/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;
      const bodyPayload: Record<string, any> = {
        content: {
          parts: [{ text }],
        },
      };
      if (model.startsWith("gemini-embedding-")) {
        bodyPayload.outputDimensionality = 1536;
      }

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify(bodyPayload),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw this.handleHttpError(response.status, errBody, reqId);
      }

      const data = (await response.json()) as { embedding?: { values?: number[] } };
      if (!Array.isArray(data.embedding?.values)) {
        throw new Error("Gemini returned invalid embedding payload");
      }
      return data.embedding.values;
    } catch (error: any) {
      if (error instanceof AIError) throw error;
      throw this.handleError(error, reqId);
    }
  }

  private handleHttpError(status: number, body: string, requestId: string): AIError {
    logger.warn({ status, requestId }, "GeminiProvider HTTP error");
    if (status === 429) {
      return new AIError(AIErrorType.RATE_LIMIT, "Gemini free-tier rate limit reached", true, 5000, requestId);
    }
    if (status === 401 || status === 403) {
      return new AIError(AIErrorType.UNAUTHORIZED, "Gemini API authentication failed", false, undefined, requestId);
    }
    if (status === 400 || status === 404) {
      return new AIError(AIErrorType.INVALID_REQUEST, `Gemini invalid request (${status}): ${body.slice(0, 200)}`, false, undefined, requestId);
    }
    return new AIError(AIErrorType.INTERNAL_ERROR, `Gemini HTTP ${status}`, true, 2000, requestId);
  }

  private handleError(error: any, requestId: string): AIError {
    logger.error({ err: error?.message, requestId }, "GeminiProvider error");
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return new AIError(AIErrorType.TIMEOUT, "Gemini request timed out", true, 2000, requestId);
    }
    return new AIError(AIErrorType.INTERNAL_ERROR, `Gemini error: ${error?.message || error}`, true, 2000, requestId);
  }
}
