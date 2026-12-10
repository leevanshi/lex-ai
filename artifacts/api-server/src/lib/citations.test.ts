import test from "node:test";
import assert from "node:assert/strict";
import { CitationService, sanitizeSourceUrl } from "./citations.ts";
import type { RetrievedLegalSource } from "./legalTypes.ts";

const SOURCES: RetrievedLegalSource[] = [
  {
    id: "chunk_a",
    documentId: "doc_a",
    title: "Negotiable Instruments Act, 1881",
    documentType: "act",
    jurisdiction: "India",
    actName: "NI Act 1881",
    section: "Section 138",
    subsection: "(a)",
    sourceUrl: "https://indiacode.nic.in/ni-act",
    effectiveFrom: "",
    version: "1881",
    language: "en",
    summary: "Cheque dishonour notice",
    text: "The payee must make a demand for payment by giving a notice in writing within thirty days of receipt of information regarding return of the cheque as unpaid.",
    score: 0.91,
    pageNumber: 42,
  },
  {
    id: "chunk_b",
    documentId: "doc_b",
    title: "Indian Contract Act, 1872",
    documentType: "act",
    jurisdiction: "India",
    actName: "Indian Contract Act 1872",
    section: "Section 73",
    sourceUrl: "javascript:alert(1)",
    effectiveFrom: "",
    version: "1872",
    language: "en",
    summary: "Damages for breach",
    text: "When a contract has been broken, the party who suffers by such breach is entitled to receive compensation for any loss or damage.",
    score: 0.78,
  },
];

test("CitationService validates valid [1]/[2] citations and strips invalid [99] claims", () => {
  const svc = new CitationService();
  const raw =
    "You must send a written notice within 30 days [1]. Breach damages may also apply [2, 99]. See https://fake-legal-site.example/hallucinated for details.";

  const result = svc.validateAndFormat(raw, SOURCES);

  assert.equal(result.citations.length, 2);
  assert.equal(result.citations[0].chunkId, "chunk_a");
  assert.equal(result.citations[0].actName, "NI Act 1881");
  assert.equal(result.citations[0].pageNumber, 42);
  assert.equal(result.citations[0].sourceUrl, "https://indiacode.nic.in/ni-act");
  assert.equal(result.citations[1].sourceUrl, ""); // javascript: URL stripped
  assert.deepEqual(result.droppedCitationNumbers, [99]);
  assert.equal(result.droppedUnverifiedUrls.length, 1);
  assert.ok(!result.answer.includes("[99]"));
  assert.ok(!result.answer.includes("fake-legal-site.example"));
  assert.ok(result.answer.includes("[1]"));
  assert.ok(result.answer.includes("[2]"));
});

test("sanitizeSourceUrl allows only http/https", () => {
  assert.equal(sanitizeSourceUrl("https://indiacode.nic.in/act"), "https://indiacode.nic.in/act");
  assert.equal(sanitizeSourceUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeSourceUrl("not-a-url"), "");
});

test("CitationService.validateContractCitations strips invalid citations and unverified URLs", () => {
  const svc = new CitationService();
  const res = svc.validateContractCitations(
    "Liability is capped at 12 months fees [1, 7] per Page 3. Visit https://evil.example/leak.",
    2
  );

  assert.deepEqual(res.citedNumbers, [1]);
  assert.deepEqual(res.droppedCitationNumbers, [7]);
  assert.equal(res.droppedUnverifiedUrls.length, 1);
  assert.ok(res.answer.includes("[1]"));
  assert.ok(!res.answer.includes("[7]"));
  assert.ok(!res.answer.includes("evil.example"));
});
