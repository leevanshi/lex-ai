import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL ||= "postgresql://localhost:5432/lexai_test";
process.env.CLERK_PUBLISHABLE_KEY ||= "pk_test_mock";
process.env.CLERK_SECRET_KEY ||= "sk_test_mock";
process.env.AWS_REGION = "ap-south-1";

const { BedrockProvider } = await import("./bedrock.ts");

test("BedrockProvider invokes Converse API and records token usage", async () => {
  const sent: any[] = [];
  const mockClient = {
    send: async (cmd: any) => {
      sent.push(cmd);
      return {
        output: {
          message: {
            content: [{ text: "Grounded legal answer [1]." }],
          },
        },
        usage: {
          inputTokens: 120,
          outputTokens: 45,
          totalTokens: 165,
        },
      };
    },
  } as any;

  const provider = new BedrockProvider(mockClient);
  const res = await provider.generateAnswer({
    systemPrompt: "System rules",
    userPrompt: "What is Section 138?",
    maxTokens: 500,
    temperature: 0.2,
  });

  assert.equal(res.content, "Grounded legal answer [1].");
  assert.equal(res.tokensUsed, 165);
  assert.equal(res.inputTokens, 120);
  assert.equal(res.outputTokens, 45);
  assert.equal(sent[0].input.system[0].text, "System rules");
});

test("BedrockProvider streams chunks via ConverseStreamCommand", async () => {
  const mockClient = {
    send: async () => ({
      stream: (async function* () {
        yield { contentBlockDelta: { delta: { text: "Clause " } } };
        yield { contentBlockDelta: { delta: { text: "analysis." } } };
        yield { metadata: { usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 } } };
      })(),
    }),
  } as any;

  const provider = new BedrockProvider(mockClient);
  let combined = "";
  for await (const chunk of provider.streamAnswer({ userPrompt: "Explain indemnity" })) {
    combined += chunk;
  }
  assert.equal(combined, "Clause analysis.");
});

test("BedrockProvider normalizes Titan v2 1024-dim embeddings to 1536 dims", async () => {
  const mock1024 = Array.from({ length: 1024 }, () => 0.05);
  const mockClient = {
    send: async () => ({
      body: new TextEncoder().encode(JSON.stringify({ embedding: mock1024 })),
    }),
  } as any;

  const provider = new BedrockProvider(mockClient);
  const vec = await provider.generateEmbedding("Section 73 Indian Contract Act");
  assert.equal(vec.length, 1536);
});
