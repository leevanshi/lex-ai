import { randomUUID } from "crypto";
import type { AIProvider, AIProviderOptions, AIProviderResponse } from "../types.ts";
import { TARGET_EMBEDDING_DIMENSIONS } from "../vectorMath.ts";

function hashToken(token: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

export class DemoProvider implements AIProvider {
  public providerName = "demo";

  async healthCheck(): Promise<boolean> {
    return true;
  }

  async generateAnswer(options: AIProviderOptions): Promise<AIProviderResponse> {
    const sys = (options.systemPrompt || "").toLowerCase();

    if (sys.includes("risklevel") && sys.includes("riskyclauses")) {
      return {
        content: JSON.stringify({
          riskLevel: "medium",
          summary:
            "Demo Mode: No external AI provider is active. Configure GEMINI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY, or Bedrock credentials for live contract risk analysis.",
          riskyClauses: [],
        }),
        requestId: randomUUID(),
        tokensUsed: 0,
      };
    }

    if (sys.includes("suggestions") && sys.includes("originaltext")) {
      return {
        content: JSON.stringify({
          suggestions: [
            {
              originalText: options.userPrompt.slice(0, 120),
              suggestedText:
                "Demo Mode: Configure an active AI provider to generate tailored redline counter-proposals.",
              reasoning:
                "No external LLM provider was available, so LexAI returned a safe placeholder response.",
            },
          ],
        }),
        requestId: randomUUID(),
        tokensUsed: 0,
      };
    }

    return {
      content: "This is a fallback demo response because no AI provider was available or configured correctly.",
      requestId: randomUUID(),
      tokensUsed: 0,
    };
  }

  async *streamAnswer(_options: AIProviderOptions): AsyncGenerator<string, void, unknown> {
    const text = "This is a fallback demo response because no AI provider was available or configured correctly.";
    const words = text.split(" ");
    for (const word of words) {
      yield word + " ";
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    // Deterministic hashed lexical projection (1536 dims, L2-normalized) so offline/demo
    // semantic search produces reproducible, similarity-preserving vectors.
    const vector = new Array<number>(TARGET_EMBEDDING_DIMENSIONS).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2);

    if (tokens.length === 0) {
      vector[0] = 1;
      return vector;
    }

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const idx = hashToken(token) % TARGET_EMBEDDING_DIMENSIONS;
      const sign = (hashToken(token, 0x9e3779b9) & 1) === 0 ? 1 : -1;
      vector[idx] += sign;

      if (i + 1 < tokens.length) {
        const bigram = `${token}_${tokens[i + 1]}`;
        const biIdx = hashToken(bigram, 0x811c9dc5) % TARGET_EMBEDDING_DIMENSIONS;
        vector[biIdx] += 0.5;
      }
    }

    let normSq = 0;
    for (const v of vector) normSq += v * v;
    const norm = Math.sqrt(normSq);
    if (norm === 0) {
      vector[0] = 1;
      return vector;
    }

    return vector.map((v) => v / norm);
  }
}
