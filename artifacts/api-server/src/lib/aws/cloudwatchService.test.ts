import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL ||= "postgresql://localhost:5432/lexai_test";
process.env.CLERK_PUBLISHABLE_KEY ||= "pk_test_mock";
process.env.CLERK_SECRET_KEY ||= "sk_test_mock";

const { estimateInferenceCostUsd } = await import("./cloudwatchService.ts");

test("estimateInferenceCostUsd returns $0 for free-tier Gemini/Llama/Demo and accurate Bedrock estimates", () => {
  assert.equal(estimateInferenceCostUsd("gemini-2.5-flash", 10000, 2000), 0);
  assert.equal(estimateInferenceCostUsd("llama-3.3-70b-versatile", 5000, 1000), 0);

  const novaCost = estimateInferenceCostUsd("amazon.nova-micro-v1:0", 1000, 1000);
  assert.equal(novaCost, 0.000175);

  const sonnetCost = estimateInferenceCostUsd("anthropic.claude-3-5-sonnet-20240620-v1:0", 1000, 1000);
  assert.equal(sonnetCost, 0.018);
});
