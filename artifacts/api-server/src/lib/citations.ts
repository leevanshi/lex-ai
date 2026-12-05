import type { RetrievedLegalSource, VerifiedCitation } from "./legalTypes.ts";
import { redactSecretLeakage } from "./prompts.ts";

export interface CitationValidationResult {
  answer: string;
  citations: VerifiedCitation[];
  verifiedSources: VerifiedCitation[];
  droppedCitationNumbers: number[];
  droppedUnverifiedUrls: string[];
}

export function sanitizeSourceUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function buildChunkExcerpt(text: string, maxLength = 260): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) return cleaned;
  const slice = cleaned.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 120 ? slice.slice(0, lastSpace) : slice).trim()}...`;
}

function toVerifiedCitation(source: RetrievedLegalSource, index: number): VerifiedCitation {
  return {
    citationNumber: index + 1,
    chunkId: source.id,
    documentId: source.documentId,
    documentTitle: source.title,
    actName: source.actName || source.title,
    section: source.section,
    subsection: source.subsection,
    sourceUrl: sanitizeSourceUrl(source.sourceUrl),
    chunkExcerpt: buildChunkExcerpt(source.text),
    pageNumber: source.pageNumber,
    relevanceScore: Number((source.score ?? 0).toFixed(3)),
    verified: true,
  };
}

export class CitationService {
  /**
   * Parses inline [1], [2], [1, 2] citations in the LLM response, validates them against
   * retrieved chunk indices, strips fabricated citation numbers and unverified URLs,
   * and returns structured VerifiedCitation metadata.
   */
  public validateAndFormat(
    rawAnswer: string,
    retrievedSources: RetrievedLegalSource[]
  ): CitationValidationResult {
    const { text: secretSafeAnswer } = redactSecretLeakage(rawAnswer || "");

    const allowedUrls = new Set(
      retrievedSources
        .map((s) => sanitizeSourceUrl(s.sourceUrl))
        .filter((u) => u.length > 0)
    );

    const droppedUnverifiedUrls: string[] = [];
    // Strip any unverified http(s) URLs hallucinated in the response text
    let sanitizedAnswer = secretSafeAnswer.replace(/https?:\/\/[^\s)\]>,"']+/gi, (matchedUrl) => {
      const normalized = sanitizeSourceUrl(matchedUrl);
      if (normalized && allowedUrls.has(normalized)) {
        return normalized;
      }
      droppedUnverifiedUrls.push(matchedUrl);
      return "[unverified-link-removed]";
    });

    const maxIndex = retrievedSources.length;
    const validCitedNumbers = new Set<number>();
    const droppedCitationNumbers: number[] = [];

    // Validate bracketed numeric citations like [1], [2], [1, 2], [1,3]
    sanitizedAnswer = sanitizedAnswer.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_full, inner: string) => {
      const nums = inner
        .split(",")
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((n) => !Number.isNaN(n));

      const validNums: number[] = [];
      for (const n of nums) {
        if (n >= 1 && n <= maxIndex) {
          validCitedNumbers.add(n);
          if (!validNums.includes(n)) validNums.push(n);
        } else {
          if (!droppedCitationNumbers.includes(n)) droppedCitationNumbers.push(n);
        }
      }

      return validNums.length > 0 ? validNums.map((n) => `[${n}]`).join("") : "";
    });

    // Clean up any double spaces created by stripping invalid citations
    sanitizedAnswer = sanitizedAnswer.replace(/ {2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();

    const verifiedSources = retrievedSources.map((src, idx) => toVerifiedCitation(src, idx));
    const citations = Array.from(validCitedNumbers)
      .sort((a, b) => a - b)
      .map((num) => verifiedSources[num - 1])
      .filter((c): c is VerifiedCitation => Boolean(c));

    return {
      answer: sanitizedAnswer,
      citations,
      verifiedSources,
      droppedCitationNumbers,
      droppedUnverifiedUrls,
    };
  }
}

export const citationService = new CitationService();
