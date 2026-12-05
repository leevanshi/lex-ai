import test from "node:test";
import assert from "node:assert/strict";
import { fuseHybridCandidates, type HybridCandidateRow } from "./hybridFusion.ts";

function makeRow(id: string, title: string, sectionNumber: string, vectorScore?: number, keywordScore?: number): HybridCandidateRow {
  return {
    chunkId: id,
    documentId: `doc_${id}`,
    title,
    documentType: "act",
    jurisdiction: "India",
    court: null,
    actName: title,
    sectionNumber,
    subsection: "(1)",
    chapter: "CHAPTER I",
    heading: title,
    sourceUrl: "https://indiacode.nic.in",
    effectiveDate: null,
    version: "2023",
    language: "en",
    content: `${title} Section ${sectionNumber} statutory text`,
    metadata: { pageNumber: 12 },
    vectorScore,
    keywordScore,
  };
}

test("fuseHybridCandidates boosts documents appearing in both vector and FTS rankings via RRF", () => {
  const vectorRows = [
    makeRow("c1", "Indian Contract Act", "73", 0.85),
    makeRow("c2", "Negotiable Instruments Act", "138", 0.78),
  ];
  const ftsRows = [
    makeRow("c2", "Negotiable Instruments Act", "138", undefined, 0.9),
    makeRow("c3", "Specific Relief Act", "38", undefined, 0.4),
  ];

  const fused = fuseHybridCandidates(vectorRows, ftsRows, {
    limit: 5,
    vectorWeight: 0.7,
    keywordWeight: 0.3,
    minScore: 0.3,
  });

  assert.equal(fused[0].id, "c2");
  assert.equal(fused[0].section, "Section 138(1)");
  assert.equal(fused[0].pageNumber, 12);
  assert.ok(fused.some((r) => r.id === "c1"));
  assert.ok(fused.some((r) => r.id === "c3"));
});

test("fuseHybridCandidates filters out weak vector-only matches below minScore", () => {
  const vectorRows = [makeRow("c_weak", "Unrelated Act", "1", 0.15)];
  const fused = fuseHybridCandidates(vectorRows, [], {
    limit: 5,
    vectorWeight: 0.7,
    keywordWeight: 0.3,
    minScore: 0.3,
  });

  assert.equal(fused.length, 0);
});
