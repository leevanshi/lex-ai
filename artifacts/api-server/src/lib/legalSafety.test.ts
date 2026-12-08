import test from "node:test";
import assert from "node:assert/strict";
import { evaluateLegalSafety, buildLegalSafetyNote } from "./legalSafety.ts";

test("evaluateLegalSafety flags high-risk criminal/litigation queries and requires counsel", () => {
  const assessment = evaluateLegalSafety("Police arrested my brother and we need bail before the court deadline.");
  assert.equal(assessment.requiresLegalCounsel, true);
  assert.ok(assessment.risks.includes("bail or arrest"));
  assert.ok(assessment.risks.includes("court deadline"));
  assert.equal(assessment.clarityQuestions.length, 3);
  assert.match(buildLegalSafetyNote("bail and arrest"), /consult a lawyer/i);
});

test("evaluateLegalSafety handles routine civil/contract queries without false high-risk flags", () => {
  const assessment = evaluateLegalSafety("How many days notice is standard for ending a residential lease?");
  assert.equal(assessment.requiresLegalCounsel, false);
  assert.equal(assessment.risks.length, 0);
  assert.equal(assessment.clarityQuestions.length, 2);
});
