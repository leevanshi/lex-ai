import test from "node:test";
import assert from "node:assert/strict";
import { DemoProvider } from "./demo.ts";

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

test("DemoProvider.generateEmbedding produces deterministic 1536-dim similarity-preserving vectors", async () => {
  const provider = new DemoProvider();
  const vecA1 = await provider.generateEmbedding("indemnification liability cap termination notice");
  const vecA2 = await provider.generateEmbedding("indemnification liability cap termination notice");
  const vecRelated = await provider.generateEmbedding("indemnification and liability cap clause");
  const vecUnrelated = await provider.generateEmbedding("cooking pasta recipe with basil and tomatoes");

  assert.equal(vecA1.length, 1536);
  assert.deepEqual(vecA1, vecA2);

  const simRelated = cosineSimilarity(vecA1, vecRelated);
  const simUnrelated = cosineSimilarity(vecA1, vecUnrelated);
  assert.ok(simRelated > simUnrelated, `Expected ${simRelated} > ${simUnrelated}`);
});

test("DemoProvider.generateAnswer returns valid JSON for contract analysis prompts", async () => {
  const provider = new DemoProvider();
  const res = await provider.generateAnswer({
    systemPrompt: "Return JSON only with keys riskLevel, summary, and riskyClauses.",
    userPrompt: "Analyze contract",
  });
  const parsed = JSON.parse(res.content);
  assert.equal(parsed.riskLevel, "medium");
  assert.ok(Array.isArray(parsed.riskyClauses));
});
