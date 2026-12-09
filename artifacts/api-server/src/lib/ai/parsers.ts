export interface NormalizedContractAnalysis {
  riskLevel: "low" | "medium" | "high";
  summary: string;
  riskyClauses: Array<{ text: string; risk: string; suggestion: string }>;
}

export interface NormalizedNegotiationSuggestions {
  suggestions: Array<{ originalText: string; suggestedText: string; reasoning: string }>;
}

export function parseJsonObject<T>(input: string, fallback: T): T {
  if (!input) return fallback;
  try {
    const match = input.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (match) {
      return JSON.parse(match[0]) as T;
    }
    return JSON.parse(input) as T;
  } catch {
    return fallback;
  }
}

export function normalizeContractAnalysis(text: string): NormalizedContractAnalysis {
  const parsed = parseJsonObject<Record<string, unknown>>(text, {});
  const rawRisk = typeof parsed.riskLevel === "string" ? parsed.riskLevel.toLowerCase().trim() : "";
  const riskLevel: "low" | "medium" | "high" =
    rawRisk === "low" || rawRisk === "medium" || rawRisk === "high" ? rawRisk : "medium";
  const summary =
    typeof parsed.summary === "string" && parsed.summary.trim().length > 0
      ? parsed.summary.trim()
      : "Contract analysis could not be completed.";
  const riskyClauses = Array.isArray(parsed.riskyClauses)
    ? parsed.riskyClauses
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          text: typeof item.text === "string" ? item.text : String(item.text ?? ""),
          risk: typeof item.risk === "string" ? item.risk : "medium",
          suggestion: typeof item.suggestion === "string" ? item.suggestion : "",
        }))
        .filter((item) => item.text.trim().length > 0 || item.suggestion.trim().length > 0)
    : [];

  return { riskLevel, summary, riskyClauses };
}

export function normalizeNegotiationSuggestions(text: string): NormalizedNegotiationSuggestions {
  const parsed = parseJsonObject<unknown>(text, { suggestions: [] });
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).suggestions)
      ? ((parsed as Record<string, unknown>).suggestions as unknown[])
      : [];

  const suggestions = rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const originalText =
        typeof item.originalText === "string"
          ? item.originalText.trim()
          : typeof item.original === "string"
            ? item.original.trim()
            : "";
      const suggestedText =
        typeof item.suggestedText === "string"
          ? item.suggestedText.trim()
          : typeof item.suggested === "string"
            ? item.suggested.trim()
            : typeof item.revision === "string"
              ? item.revision.trim()
              : "";
      const reasoning =
        typeof item.reasoning === "string"
          ? item.reasoning.trim()
          : typeof item.explanation === "string"
            ? item.explanation.trim()
            : "";

      return { originalText, suggestedText, reasoning };
    })
    .filter((item) => item.suggestedText.length > 0 || item.reasoning.length > 0);

  return { suggestions };
}
