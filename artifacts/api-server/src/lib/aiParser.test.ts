import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeContractAnalysis,
  normalizeNegotiationSuggestions,
} from "./ai/parsers.ts";

test("normalizeContractAnalysis normalizes riskLevel, summary, and riskyClauses", () => {
  const result = normalizeContractAnalysis(`\`\`\`json
{
  "riskLevel": "HIGH",
  "summary": "  Uncapped liability and unilateral termination. ",
  "riskyClauses": [
    { "text": "Unlimited liability", "risk": "high", "suggestion": "Cap at 12 months fees" },
    { "text": "", "suggestion": "" },
    "invalid-entry"
  ]
}
\`\`\``);

  assert.equal(result.riskLevel, "high");
  assert.equal(result.summary, "Uncapped liability and unilateral termination.");
  assert.equal(result.riskyClauses.length, 1);
  assert.equal(result.riskyClauses[0].text, "Unlimited liability");
});

test("normalizeContractAnalysis provides safe defaults on malformed output", () => {
  const result = normalizeContractAnalysis("not valid json");
  assert.equal(result.riskLevel, "medium");
  assert.equal(result.summary, "Contract analysis could not be completed.");
  assert.deepEqual(result.riskyClauses, []);
});

test("normalizeNegotiationSuggestions validates and normalizes suggestion items", () => {
  const result = normalizeNegotiationSuggestions(`Here are suggestions:
{
  "suggestions": [
    {
      "originalText": "  Indemnify for all losses  ",
      "suggestedText": " Indemnify up to fees paid ",
      "reasoning": " Limits disproportionate exposure "
    },
    {
      "original": "Unilateral change",
      "revision": "Written mutual amendment",
      "explanation": "Protects both parties"
    },
    null,
    { "originalText": "Empty suggestion", "suggestedText": "", "reasoning": "" }
  ]
}`);

  assert.equal(result.suggestions.length, 2);
  assert.deepEqual(result.suggestions[0], {
    originalText: "Indemnify for all losses",
    suggestedText: "Indemnify up to fees paid",
    reasoning: "Limits disproportionate exposure",
  });
  assert.deepEqual(result.suggestions[1], {
    originalText: "Unilateral change",
    suggestedText: "Written mutual amendment",
    reasoning: "Protects both parties",
  });
});

test("normalizeNegotiationSuggestions handles array responses and invalid payloads safely", () => {
  const arrayPayload = normalizeNegotiationSuggestions(
    JSON.stringify([
      {
        originalText: "30 days auto-renewal",
        suggestedText: "60 days prior written notice",
        reasoning: "Avoids accidental lock-in",
      },
    ])
  );
  assert.equal(arrayPayload.suggestions.length, 1);
  assert.equal(arrayPayload.suggestions[0].suggestedText, "60 days prior written notice");

  const malformed = normalizeNegotiationSuggestions("plain text fallback");
  assert.deepEqual(malformed, { suggestions: [] });
});
