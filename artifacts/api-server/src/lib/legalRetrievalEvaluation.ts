import { LegalChunker } from "./ingestion/legalChunker.ts";
import { INDIAN_LEGAL_SEED_CORPUS } from "./indianLegalCorpus.ts";
import type { RetrievedLegalSource } from "./legalTypes.ts";

const chunker = new LegalChunker();

function buildInMemoryCorpusChunks(): RetrievedLegalSource[] {
  const all: RetrievedLegalSource[] = [];
  INDIAN_LEGAL_SEED_CORPUS.forEach((doc, docIdx) => {
    const chunks = chunker.chunkDocument(doc.text, doc.metadata.documentType, {
      context: {
        actName: doc.metadata.actName,
        title: doc.metadata.title,
        jurisdiction: doc.metadata.jurisdiction,
        sourceUrl: doc.metadata.sourceUrl,
      },
    });
    chunks.forEach((chunk, chunkIdx) => {
      all.push({
        id: `seed_${docIdx}_${chunkIdx}`,
        documentId: `doc_${docIdx}`,
        title: doc.metadata.title,
        documentType: doc.metadata.documentType,
        jurisdiction: doc.metadata.jurisdiction || "India",
        actName: doc.metadata.actName,
        section: chunk.metadata.sectionNumber
          ? `Section ${chunk.metadata.sectionNumber}${chunk.metadata.subsection || ""}`
          : chunk.metadata.chapter || "General",
        sectionNumber: chunk.metadata.sectionNumber,
        subsection: chunk.metadata.subsection,
        chapter: chunk.metadata.chapter,
        heading: chunk.metadata.heading,
        sourceUrl: doc.metadata.sourceUrl || "",
        effectiveFrom: "",
        version: doc.metadata.version || "",
        language: doc.metadata.language || "en",
        summary: "",
        text: chunk.content,
        score: 0,
      });
    });
  });
  return all;
}

function scoreLexicalChunk(query: string, source: RetrievedLegalSource): number {
  const lowerQ = query.toLowerCase();
  const tokens = lowerQ.split(/\W+/).filter((t) => t.length > 2);
  const haystack = `${source.title} ${source.actName || ""} ${source.section} ${source.text}`.toLowerCase();
  let hits = 0;
  for (const t of tokens) {
    if (haystack.includes(t)) hits += 1;
  }
  if (hits === 0) return 0;
  const overlap = hits / Math.max(1, tokens.length);
  const phraseBonus = haystack.includes(lowerQ) ? 0.3 : 0;
  return Number(Math.min(1, overlap + phraseBonus).toFixed(4));
}

const dataset = [
  {
    query: "My landlord has refused to return my security deposit.",
    expectedTitle: "Transfer of Property Act",
    description: "tenant-landlord deposit issue",
  },
  {
    query: "I received a bounced cheque from a client and want to know Section 138 notice rules.",
    expectedTitle: "Negotiable Instruments Act",
    description: "cheque dishonour terminology",
  },
  {
    query: "I need a perpetual injunction to restrain misuse of confidential client lists.",
    expectedTitle: "Specific Relief Act",
    description: "injunction and confidential client list issue",
  },
  {
    query: "Workplace sexual harassment Internal Complaints Committee procedure.",
    expectedTitle: "Sexual Harassment of Women at Workplace",
    description: "POSH legal terminology",
  },
  {
    query: "Right to Information 30 days response from Public Information Officer.",
    expectedTitle: "Right to Information Act",
    description: "RTI disclosure timeline",
  },
];

function evaluate() {
  const corpusChunks = buildInMemoryCorpusChunks();

  const rows = dataset.map(({ query, expectedTitle, description }) => {
    const ranked = corpusChunks
      .map((chunk) => ({ ...chunk, score: scoreLexicalChunk(query, chunk) }))
      .filter((c) => c.score >= 0.25)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const correctSourceAppears = ranked.some((c) =>
      c.title.toLowerCase().includes(expectedTitle.toLowerCase())
    );
    const topHit = ranked[0]?.title ?? null;
    const rankingQuality = topHit?.toLowerCase().includes(expectedTitle.toLowerCase()) ? 1 : 0;

    return {
      query,
      description,
      expectedTitle,
      topHit,
      correctSourceAppears,
      rankingQuality,
    };
  });

  const summary = {
    total: rows.length,
    correctSourceAppears: rows.filter((r) => r.correctSourceAppears).length,
    rankingQuality: rows.filter((r) => r.rankingQuality === 1).length,
  };

  console.log(JSON.stringify({ summary, rows }, null, 2));

  if (summary.correctSourceAppears < rows.length) {
    throw new Error("Offline corpus evaluation failed for one or more queries.");
  }
}

evaluate();
console.log("Retrieval evaluation passed.");
