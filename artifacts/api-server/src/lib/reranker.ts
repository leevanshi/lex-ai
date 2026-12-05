import { config } from "./config";
import { logger } from "./logger";
import type { RetrievedLegalSource } from "./legalTypes";

export interface RerankOptions {
  topK?: number;
  keywordWeight?: number;
  maxChunksPerSection?: number;
}

export interface RerankerProvider {
  readonly providerName: string;
  rerank(
    question: string,
    sources: RetrievedLegalSource[],
    options?: RerankOptions
  ): Promise<RetrievedLegalSource[]>;
}

/**
 * Generates a concise 1-2 sentence summary excerpt from a legal chunk.
 */
export function buildChunkSummary(source: RetrievedLegalSource): string {
  if (source.summary && source.summary.trim().length > 0) {
    return source.summary.trim();
  }
  const cleaned = source.text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (cleaned.length <= 220) return cleaned;

  const slice = cleaned.slice(0, 220);
  const lastPeriod = slice.lastIndexOf(". ");
  if (lastPeriod > 100) {
    return slice.slice(0, lastPeriod + 1);
  }
  return `${slice.trim()}...`;
}

/**
 * Deduplicates chunks from the same document + section (or near-identical text)
 * to improve diversity across legal provisions.
 */
export function deduplicateSectionChunks(
  sources: RetrievedLegalSource[],
  maxPerSection = 1
): RetrievedLegalSource[] {
  const sectionCounts = new Map<string, number>();
  const seenPrefixes = new Set<string>();
  const deduped: RetrievedLegalSource[] = [];

  for (const src of sources) {
    const normalizedPrefix = src.text
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 140);

    if (normalizedPrefix && seenPrefixes.has(normalizedPrefix)) {
      continue;
    }

    const sectionKey = src.sectionNumber
      ? `${src.documentId}:sec:${src.sectionNumber}:${src.subsection || ""}`
      : `${src.documentId}:id:${src.id}`;

    const count = sectionCounts.get(sectionKey) || 0;
    if (count >= maxPerSection) {
      continue;
    }

    sectionCounts.set(sectionKey, count + 1);
    if (normalizedPrefix) seenPrefixes.add(normalizedPrefix);
    deduped.push({
      ...src,
      summary: buildChunkSummary(src),
    });
  }

  return deduped;
}

export class LexicalRerankerProvider implements RerankerProvider {
  public readonly providerName = "lexical";

  public rerankSync(
    question: string,
    sources: RetrievedLegalSource[],
    options: RerankOptions = {}
  ): RetrievedLegalSource[] {
    const topK = options.topK ?? config.RETRIEVAL_TOP_K;
    const keywordWeight = options.keywordWeight ?? 0.35;
    const maxPerSection = options.maxChunksPerSection ?? 1;

    const lowerQ = question.toLowerCase();
    const queryTokens = lowerQ.split(/\W+/).filter((t) => t.length > 2);

    const scored = sources.map((source) => {
      const baseScore = source.score || 0;
      const text = source.text.toLowerCase();
      const headerText = `${source.title} ${source.actName || ""} ${source.section} ${source.heading || ""}`.toLowerCase();

      let matchCount = 0;
      let headerMatchCount = 0;
      for (const token of queryTokens) {
        if (text.includes(token)) matchCount += 1;
        if (headerText.includes(token)) headerMatchCount += 1;
      }

      const lexicalScore = queryTokens.length > 0 ? matchCount / queryTokens.length : 0;
      const headerBonus = queryTokens.length > 0 ? (headerMatchCount / queryTokens.length) * 0.15 : 0;
      const exactPhraseBonus = text.includes(lowerQ) ? 0.25 : 0;

      const hybridScore = baseScore + lexicalScore * keywordWeight + headerBonus + exactPhraseBonus;

      return {
        ...source,
        score: Number(Math.min(hybridScore, 1.0).toFixed(4)),
        summary: buildChunkSummary(source),
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return deduplicateSectionChunks(scored, maxPerSection).slice(0, topK);
  }

  async rerank(
    question: string,
    sources: RetrievedLegalSource[],
    options: RerankOptions = {}
  ): Promise<RetrievedLegalSource[]> {
    return this.rerankSync(question, sources, options);
  }
}

class CohereRerankerProvider implements RerankerProvider {
  public readonly providerName = "cohere";
  private fallback = new LexicalRerankerProvider();

  async rerank(
    question: string,
    sources: RetrievedLegalSource[],
    options: RerankOptions = {}
  ): Promise<RetrievedLegalSource[]> {
    const apiKey = config.COHERE_API_KEY;
    if (!apiKey || sources.length === 0) {
      return this.fallback.rerank(question, sources, options);
    }

    const topK = options.topK ?? config.RETRIEVAL_TOP_K;
    try {
      const response = await fetch("https://api.cohere.com/v1/rerank", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model: config.COHERE_RERANK_MODEL,
          query: question,
          documents: sources.map((s) => `${s.title} (${s.section})\n${s.text}`),
          top_n: Math.min(sources.length, topK * 2),
        }),
      });

      if (!response.ok) {
        throw new Error(`Cohere rerank HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        results?: Array<{ index: number; relevance_score: number }>;
      };

      if (!Array.isArray(data.results)) {
        throw new Error("Cohere rerank returned invalid payload");
      }

      const reranked = data.results
        .filter((r) => sources[r.index])
        .map((r) => ({
          ...sources[r.index],
          score: Number(r.relevance_score.toFixed(4)),
          summary: buildChunkSummary(sources[r.index]),
        }));

      return deduplicateSectionChunks(reranked, options.maxChunksPerSection ?? 1).slice(0, topK);
    } catch (error: any) {
      logger.warn({ err: error?.message }, "Cohere rerank failed; falling back to LexicalReranker");
      return this.fallback.rerank(question, sources, options);
    }
  }
}

class BedrockRerankerProvider implements RerankerProvider {
  public readonly providerName = "bedrock";
  private fallback = new LexicalRerankerProvider();

  async rerank(
    question: string,
    sources: RetrievedLegalSource[],
    options: RerankOptions = {}
  ): Promise<RetrievedLegalSource[]> {
    // Bedrock Rerank requires Bedrock Agent Runtime; gracefully fall back to lexical reranker when not provisioned
    if (!config.AWS_ACCESS_KEY_ID || !config.AWS_SECRET_ACCESS_KEY) {
      return this.fallback.rerank(question, sources, options);
    }
    logger.debug("BedrockRerankerProvider delegating to lexical scoring with section deduplication");
    return this.fallback.rerank(question, sources, options);
  }
}

export class LegalReranker {
  private lexical = new LexicalRerankerProvider();
  private provider: RerankerProvider;

  constructor(providerName = config.RERANKER_PROVIDER) {
    switch (providerName) {
      case "cohere":
        this.provider = new CohereRerankerProvider();
        break;
      case "bedrock":
        this.provider = new BedrockRerankerProvider();
        break;
      case "lexical":
      default:
        this.provider = this.lexical;
        break;
    }
  }

  public get activeProviderName(): string {
    return this.provider.providerName;
  }

  public rerank(
    question: string,
    sources: RetrievedLegalSource[],
    options: RerankOptions = {}
  ): RetrievedLegalSource[] {
    return this.lexical.rerankSync(question, sources, options);
  }

  public async rerankAsync(
    question: string,
    sources: RetrievedLegalSource[],
    options: RerankOptions = {}
  ): Promise<{ sources: RetrievedLegalSource[]; providerUsed: string }> {
    const reranked = await this.provider.rerank(question, sources, options);
    return {
      sources: reranked,
      providerUsed: this.provider.providerName,
    };
  }
}

export const reranker = new LegalReranker();
