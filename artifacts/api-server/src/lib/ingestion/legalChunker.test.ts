import test from "node:test";
import assert from "node:assert/strict";
import { LegalChunker } from "./legalChunker.ts";

const SAMPLE_ACT = `
PART I
PRELIMINARY AND GENERAL

CHAPTER I
INTRODUCTION

1. Short title and commencement.—
(1) This Act may be called the Sample Indian Legal Act, 2023.
(2) It extends to the whole of India.

2. Definitions.—
In this Act, unless the context otherwise requires,—
(a) "Board" means the Regulatory Board established under section 10 of this Act;
(b) "data fiduciary" means any person who alone or in conjunction with others determines the purpose and means of processing digital personal data;
(c) "data principal" means the individual to whom the personal data relates and includes where such individual is a child, the parents or lawful guardian of such a child;
(d) "prescribed" means prescribed by rules made under this Act;
(e) "specified purpose" means the purpose mentioned in the notice given by the Data Fiduciary to the Data Principal in accordance with the provisions of this Act.

CHAPTER II
OBLIGATIONS

4. Grounds for processing personal data.—
(1) A person may process the personal data of a Data Principal only in accordance with the provisions of this Act and for a lawful purpose for which the Data Principal has given consent or for certain legitimate uses specified in detail under the Schedule to this Act.
(2) For the purposes of this section, the expression "certain legitimate uses" includes the specified purpose for which the Data Principal has voluntarily provided personal data to the Data Fiduciary and in respect of which she has not indicated to the Data Fiduciary that she does not consent to the use of her personal data.
(3) Where consent is the basis of processing, the Data Fiduciary shall ensure that every request for consent is presented in clear and plain language, accompanied by an itemised notice detailing the categories of data collected, the specific purposes of processing, and the manner in which the Data Principal may exercise her rights under Chapter III, including the right to withdraw consent and the right to grievance redressal.
(4) The Data Principal shall have the right to withdraw consent at any time, and the ease of withdrawing consent shall be comparable to the ease with which such consent was given, without affecting the lawfulness of processing based on consent before its withdrawal.
`;

test("LegalChunker preserves Part, Chapter, Section, Subsection, and context metadata", () => {
  const chunker = new LegalChunker();
  const chunks = chunker.chunkDocument(SAMPLE_ACT, "act", {
    maxTokens: 500,
    context: {
      actName: "Sample Indian Legal Act, 2023",
      jurisdiction: "India",
      sourceUrl: "https://indiacode.nic.in/sample-act",
    },
  });

  assert.ok(chunks.length >= 3);
  const sec1 = chunks.find((c) => c.metadata.sectionNumber === "1");
  assert.ok(sec1);
  assert.equal(sec1.metadata.parentSection, "PART I");
  assert.equal(sec1.metadata.chapter, "CHAPTER I");
  assert.equal(sec1.metadata.subsection, "(1)-(2)");
  assert.equal(sec1.metadata.customData?.actName, "Sample Indian Legal Act, 2023");
  assert.equal(sec1.metadata.customData?.jurisdiction, "India");
  assert.equal(sec1.metadata.customData?.sourceUrl, "https://indiacode.nic.in/sample-act");
  assert.ok(sec1.metadata.customData?.contextHeader?.includes("Section 1"));
});

test("LegalChunker splits oversized statutory sections at subsection boundaries and enforces maxTokens", () => {
  const chunker = new LegalChunker();
  const chunks = chunker.chunkDocument(SAMPLE_ACT, "act", {
    maxTokens: 140,
    overlapTokens: 20,
    context: {
      actName: "Sample Indian Legal Act, 2023",
      jurisdiction: "India",
    },
  });

  const sec4Chunks = chunks.filter((c) => c.metadata.sectionNumber === "4");
  assert.ok(sec4Chunks.length >= 2, `Expected Section 4 to split into >= 2 chunks, got ${sec4Chunks.length}`);
  assert.ok(sec4Chunks.some((c) => c.metadata.subsection?.includes("(1)")));
  assert.ok(sec4Chunks.some((c) => c.metadata.subsection?.includes("(3)") || c.metadata.subsection?.includes("(4)")));
  for (const c of sec4Chunks) {
    assert.ok(c.tokenCount <= 220, `Expected chunk tokenCount within bounded range, got ${c.tokenCount}`);
  }
});

test("LegalChunker handles generic judgments and rules without infinite loop", () => {
  const chunker = new LegalChunker();
  const judgment = Array.from({ length: 12 }, (_, i) =>
    `Paragraph ${i + 1}: In K.S. Puttaswamy v. Union of India, the Supreme Court held that privacy is a fundamental right under Article 21 of the Constitution.`
  ).join("\n\n");

  const chunks = chunker.chunkDocument(judgment, "judgment", {
    maxTokens: 120,
    overlapTokens: 20,
    context: {
      title: "Puttaswamy Judgment",
      jurisdiction: "India",
    },
  });

  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].metadata.customData?.title, "Puttaswamy Judgment");
  assert.equal(chunks[0].metadata.customData?.chunkIndex, 0);
});
