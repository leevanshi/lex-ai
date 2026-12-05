export interface RetrievedLegalSource {
  id: string; // chunkId
  documentId: string;
  title: string;
  documentType: "act" | "rule" | "guideline" | "judgment" | string;
  jurisdiction: string;
  court?: string;
  actName?: string;
  section: string;
  sectionNumber?: string;
  subsection?: string;
  chapter?: string;
  heading?: string;
  sourceUrl: string;
  effectiveFrom: string;
  version: string;
  language: string;
  summary: string;
  text: string;
  score: number;
  vectorScore?: number;
  keywordScore?: number;
  rrfScore?: number;
  pageNumber?: number;
  metadata?: Record<string, any>;
}

export interface VerifiedCitation {
  citationNumber: number;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  actName?: string;
  section: string;
  subsection?: string;
  sourceUrl: string;
  chunkExcerpt: string;
  pageNumber?: number;
  relevanceScore: number;
  verified: true;
}

export interface RetrievalMetadata {
  strategy: "hybrid_rrf" | "vector_only" | "keyword_only";
  totalCandidates: number;
  returnedCount: number;
  rerankerProvider: string;
  topK: number;
  vectorWeight: number;
  keywordWeight: number;
  minSimilarity: number;
  latencyMs: number;
}
