import { randomUUID } from "crypto";
import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseStreamCommand,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import type { AIProvider, AIProviderOptions, AIProviderResponse } from "../types.ts";
import { AIError, AIErrorType } from "../types.ts";
import { config } from "../../config.ts";
import { logger } from "../../logger.ts";
import { normalizeVectorDimensions } from "../vectorMath.ts";
import { createBedrockClient } from "../../aws/config.ts";

export class BedrockProvider implements AIProvider {
  public providerName = "bedrock";
  private client: BedrockRuntimeClient;

  constructor(client?: BedrockRuntimeClient) {
    this.client = client ?? createBedrockClient();
  }

  async healthCheck(): Promise<boolean> {
    return Boolean(config.AWS_REGION && (config.AWS_ACCESS_KEY_ID || process.env.AWS_EXECUTION_ENV));
  }

  async generateAnswer(options: AIProviderOptions): Promise<AIProviderResponse> {
    const reqId = randomUUID();
    const modelId = options.model || config.AWS_BEDROCK_MODEL_ID;
    const startedAt = Date.now();

    try {
      const command = new ConverseCommand({
        modelId,
        messages: [
          {
            role: "user",
            content: [{ text: options.userPrompt }],
          },
        ],
        ...(options.systemPrompt
          ? { system: [{ text: options.systemPrompt }] }
          : {}),
        inferenceConfig: {
          maxTokens: options.maxTokens || 1500,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        },
      });

      const response = await this.client.send(command, {
        abortSignal: AbortSignal.timeout(30000),
      });

      const textParts =
        response.output?.message?.content
          ?.map((block) => ("text" in block && typeof block.text === "string" ? block.text : ""))
          .filter(Boolean) ?? [];
      const content = textParts.join("");
      const inputTokens = response.usage?.inputTokens ?? 0;
      const outputTokens = response.usage?.outputTokens ?? 0;
      const totalTokens = response.usage?.totalTokens ?? inputTokens + outputTokens;
      const latencyMs = Date.now() - startedAt;

      // Redacted structured telemetry: never log legal prompt/response content
      logger.info(
        {
          provider: "bedrock",
          modelId,
          requestId: reqId,
          inputTokens,
          outputTokens,
          totalTokens,
          latencyMs,
        },
        "Bedrock Converse completed",
      );

      return {
        content,
        requestId: reqId,
        tokensUsed: totalTokens,
        inputTokens,
        outputTokens,
        latencyMs,
      };
    } catch (error: any) {
      throw this.handleError(error, reqId);
    }
  }

  async *streamAnswer(options: AIProviderOptions): AsyncGenerator<string, void, unknown> {
    const reqId = randomUUID();
    const modelId = options.model || config.AWS_BEDROCK_MODEL_ID;

    try {
      const command = new ConverseStreamCommand({
        modelId,
        messages: [
          {
            role: "user",
            content: [{ text: options.userPrompt }],
          },
        ],
        ...(options.systemPrompt
          ? { system: [{ text: options.systemPrompt }] }
          : {}),
        inferenceConfig: {
          maxTokens: options.maxTokens || 1500,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        },
      });

      const response = await this.client.send(command, {
        abortSignal: AbortSignal.timeout(30000),
      });

      if (!response.stream) {
        const fallback = await this.generateAnswer(options);
        if (fallback.content) yield fallback.content;
        return;
      }

      for await (const event of response.stream) {
        if (event.contentBlockDelta?.delta && "text" in event.contentBlockDelta.delta) {
          const text = event.contentBlockDelta.delta.text;
          if (text) yield text;
        }
        if (event.metadata?.usage) {
          logger.info(
            {
              provider: "bedrock-stream",
              modelId,
              requestId: reqId,
              inputTokens: event.metadata.usage.inputTokens ?? 0,
              outputTokens: event.metadata.usage.outputTokens ?? 0,
              totalTokens: event.metadata.usage.totalTokens ?? 0,
            },
            "Bedrock ConverseStream completed",
          );
        }
      }
    } catch (error: any) {
      throw this.handleError(error, reqId);
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const reqId = randomUUID();
    const modelId = config.AWS_BEDROCK_EMBEDDING_MODEL_ID;
    const isTitanV2 = modelId.includes("titan-embed-text-v2");
    const payload = isTitanV2
      ? { inputText: text, dimensions: 1024, normalize: true }
      : { inputText: text };

    try {
      const command = new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(payload),
      });

      const response = await this.client.send(command, {
        abortSignal: AbortSignal.timeout(30000),
      });
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      if (!Array.isArray(responseBody.embedding)) {
        throw new Error("Bedrock embedding returned invalid vector");
      }
      return normalizeVectorDimensions(responseBody.embedding);
    } catch (error: any) {
      throw this.handleError(error, reqId);
    }
  }

  private handleError(error: any, requestId: string): AIError {
    logger.error({ errName: error?.name, errMessage: error?.message, requestId }, "BedrockProvider Error");

    if (error?.name === "ThrottlingException" || error?.$metadata?.httpStatusCode === 429) {
      return new AIError(AIErrorType.RATE_LIMIT, "Bedrock rate limit exceeded", true, 5000, requestId);
    }
    if (error?.name === "ValidationException") {
      return new AIError(AIErrorType.INVALID_REQUEST, `Bedrock validation error: ${error.message}`, false, undefined, requestId);
    }
    if (error?.name === "AccessDeniedException" || error?.name === "UnauthorizedException") {
      return new AIError(AIErrorType.UNAUTHORIZED, "Bedrock access denied", false, undefined, requestId);
    }
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return new AIError(AIErrorType.TIMEOUT, "Bedrock request timed out", true, 2000, requestId);
    }

    return new AIError(AIErrorType.INTERNAL_ERROR, `Bedrock internal error: ${error?.message || error}`, true, 2000, requestId);
  }
}
