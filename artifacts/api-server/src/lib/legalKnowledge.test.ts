import test from "node:test";
import assert from "node:assert/strict";
import { LegalChunker } from "./ingestion/legalChunker.ts";
import { INDIAN_LEGAL_SEED_CORPUS } from "./indianLegalCorpus.ts";

test("authoritative Indian legal seed corpus chunks cleanly without empty documents", () => {
  const chunker = new LegalChunker();
  assert.ok(INDIAN_LEGAL_SEED_CORPUS.length >= 10);

  for (const doc of INDIAN_LEGAL_SEED_CORPUS) {
    const chunks = chunker.chunkDocument(doc.text, doc.metadata.documentType, {
      context: {
        actName: doc.metadata.actName,
        title: doc.metadata.title,
        jurisdiction: doc.metadata.jurisdiction,
        sourceUrl: doc.metadata.sourceUrl,
      },
    });
    assert.ok(chunks.length >= 1, `Expected chunks for ${doc.metadata.title}`);
    for (const chunk of chunks) {
      assert.ok(chunk.content.length > 20);
      assert.ok(chunk.contentHash.length === 64);
      assert.equal(chunk.metadata.customData?.jurisdiction, "India");
    }
  }
});

test("Negotiable Instruments Act seed preserves Section 138 and subsections", () => {
  const niAct = INDIAN_LEGAL_SEED_CORPUS.find((d) =>
    d.metadata.title.includes("Negotiable Instruments Act")
  );
  assert.ok(niAct);

  const chunker = new LegalChunker();
  const chunks = chunker.chunkDocument(niAct.text, niAct.metadata.documentType);
  const sec138 = chunks.find((c) => c.metadata.sectionNumber === "138");
  assert.ok(sec138);
  assert.ok(sec138.metadata.subsection?.includes("(1)"));
});

test("Transfer of Property Act seed preserves Section 108 security deposit refund guidance", () => {
  const tpa = INDIAN_LEGAL_SEED_CORPUS.find((d) =>
    d.metadata.title.includes("Transfer of Property Act")
  );
  assert.ok(tpa);

  const chunker = new LegalChunker();
  const chunks = chunker.chunkDocument(tpa.text, tpa.metadata.documentType);
  const sec108 = chunks.find((c) => c.metadata.sectionNumber === "108");
  assert.ok(sec108);
  assert.ok(sec108.content.toLowerCase().includes("security deposit"));
});
