import type { RetrievedLegalSource } from "./legalTypes.ts";

export interface HybridCandidateRow {
  chunkId: string;
  documentId: string;
  title: string;
  documentType: string;
  jurisdiction: string | null;
  court: string | null;
  actName: string | null;
  sectionNumber: string | null;
  subsection: string | null;
  chapter: string | null;
  heading: string | null;
  sourceUrl: string | null;
  effectiveDate: Date | null;
  version: string | null;
  language: string;
  content: string;
  metadata: unknown;
  vectorScore?: number;
  keywordScore?: number;
}

const RRF_K = 60;

/**
 * Pure Reciprocal Rank Fusion + weighted hybrid combination over vector and Postgres FTS candidates.
 */
export function fuseHybridCandidates(
  vectorRows: HybridCandidateRow[],
  ftsRows: HybridCandidateRow[],
  options: {
    limit: number;
    vectorWeight: number;
    keywordWeight: number;
    minScore: number;
  }
): RetrievedLegalSource[] {
  const byId = new Map<
    string,
    {
      row: HybridCandidateRow;
      vectorRank?: number;
      ftsRank?: number;
      vectorScore: number;
      keywordScore: number;
    }
  >();

  vectorRows.forEach((row, idx) => {
    byId.set(row.chunkId, {
      row,
      vectorRank: idx + 1,
      vectorScore: row.vectorScore ?? 0,
      keywordScore: 0,
    });
  });

  const maxFtsScore = ftsRows.reduce((max, r) => Math.max(max, r.keywordScore ?? 0), 0) || 1;

  ftsRows.forEach((row, idx) => {
    const normalizedKw = (row.keywordScore ?? 0) / maxFtsScore;
    const existing = byId.get(row.chunkId);
    if (existing) {
      existing.ftsRank = idx + 1;
      existing.keywordScore = normalizedKw;
    } else {
      byId.set(row.chunkId, {
        row,
        ftsRank: idx + 1,
        vectorScore: 0,
        keywordScore: normalizedKw,
      });
    }
  });

  const fused: RetrievedLegalSource[] = [];

  for (const entry of byId.values()) {
    const { row, vectorRank, ftsRank, vectorScore, keywordScore } = entry;

    if (!ftsRank && vectorScore < options.minScore) {
      continue;
    }

    const rrfVector = vectorRank ? options.vectorWeight * (1 / (RRF_K + vectorRank)) : 0;
    const rrfKeyword = ftsRank ? options.keywordWeight * (1 / (RRF_K + ftsRank)) : 0;
    const rrfScore = rrfVector + rrfKeyword;

    const weightedScore =
      options.vectorWeight * Math.max(0, vectorScore) +
      options.keywordWeight * Math.max(0, keywordScore);

    const maxPossibleRrf =
      options.vectorWeight * (1 / (RRF_K + 1)) + options.keywordWeight * (1 / (RRF_K + 1));
    const normalizedRrf = maxPossibleRrf > 0 ? rrfScore / maxPossibleRrf : 0;
    const combinedScore = Number((0.5 * weightedScore + 0.5 * normalizedRrf).toFixed(4));

    const metaObj = (
      row.metadata && typeof row.metadata === "object" ? row.metadata : {}
    ) as Record<string, any>;
    const sectionLabel = row.sectionNumber
      ? `Section ${row.sectionNumber}${row.subsection ? row.subsection : ""}`
      : row.chapter || row.heading || "General";

    fused.push({
      id: row.chunkId,
      documentId: row.documentId,
      title: row.title,
      documentType: row.documentType,
      jurisdiction: row.jurisdiction || "India",
      court: row.court || undefined,
      actName: row.actName || undefined,
      section: sectionLabel,
      sectionNumber: row.sectionNumber || undefined,
      subsection: row.subsection || undefined,
      chapter: row.chapter || undefined,
      heading: row.heading || undefined,
      sourceUrl: row.sourceUrl || "",
      effectiveFrom: row.effectiveDate ? row.effectiveDate.toISOString() : "",
      version: row.version || "",
      language: row.language,
      summary: "",
      text: row.content,
      score: combinedScore,
      vectorScore,
      keywordScore,
      rrfScore,
      pageNumber: typeof metaObj.pageNumber === "number" ? metaObj.pageNumber : undefined,
      metadata: metaObj,
    });
  }

  fused.sort((a, b) => b.score - a.score);
  return fused.slice(0, options.limit);
}
