import { retrievalSystem } from "./retrieval";
import { reranker } from "./reranker";
import { config } from "./config";

const EVALUATION_DATASET = [
  {
    query: "What is the penalty for not returning a security deposit?",
    expectedDocumentTitle: "Transfer of Property Act",
  },
  {
    query: "What rights do I have if I buy a defective electronic product?",
    expectedDocumentTitle: "Consumer Protection Act",
  },
  {
    query: "Can a company refuse to provide information under RTI?",
    expectedDocumentTitle: "Right to Information Act",
  },
  {
    query: "What is the notice period after a bounced cheque under Section 138?",
    expectedDocumentTitle: "Negotiable Instruments Act",
  },
];

async function runEvaluation() {
  console.log("Starting Live DB RAG Evaluation Pipeline...\n");

  const totalQueries = EVALUATION_DATASET.length;
  let top1Hits = 0;
  let top5Hits = 0;

  for (const item of EVALUATION_DATASET) {
    console.log(`Evaluating Query: "${item.query}"`);

    const rawSources = await retrievalSystem.retrieveRelevantSources(item.query, {
      limit: Math.max(config.RETRIEVAL_TOP_K * 3, 15),
      minScore: config.RETRIEVAL_MIN_SIMILARITY,
    });

    const { sources: rankedSources, providerUsed } = await reranker.rerankAsync(item.query, rawSources, {
      topK: config.RETRIEVAL_TOP_K,
    });

    const expectedLower = item.expectedDocumentTitle.toLowerCase();
    const isTop1 = Boolean(rankedSources[0]?.title?.toLowerCase().includes(expectedLower));
    const isTop5 = rankedSources.some((source) =>
      source.title?.toLowerCase().includes(expectedLower)
    );

    console.log(`Reranker Provider: ${providerUsed}`);
    console.log(`Expected Document: ${item.expectedDocumentTitle}`);
    console.log(`Retrieved Top 1: ${rankedSources[0]?.title || "None"}`);
    console.log(`Top 5 Contains Expected: ${isTop5 ? "Yes" : "No"}`);

    if (isTop5) top5Hits++;
    if (isTop1) top1Hits++;
    console.log("---");
  }

  console.log("\nEvaluation Complete:");
  console.log(`Total Queries: ${totalQueries}`);
  console.log(`Top-1 Accuracy: ${Math.round((top1Hits / totalQueries) * 100)}%`);
  console.log(`Top-5 Recall: ${Math.round((top5Hits / totalQueries) * 100)}%`);
}

runEvaluation().catch(console.error);
