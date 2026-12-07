import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL ||= "postgresql://localhost:5432/lexai_test";
process.env.CLERK_PUBLISHABLE_KEY ||= "pk_test_mock";
process.env.CLERK_SECRET_KEY ||= "sk_test_mock";

const { OllamaProvider } = await import("./ollama.ts");

test("OllamaProvider.streamAnswer parses NDJSON stream chunks incrementally", async () => {
  const originalFetch = globalThis.fetch;
  const encoder = new TextEncoder();

  globalThis.fetch = (async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"message":{"content":"Section "},"done":false}\n'));
        controller.enqueue(encoder.encode('{"message":{"content":"138 "},"done":false}\n'));
        controller.enqueue(encoder.encode('{"message":{"content":"applies."},"done":true}\n'));
        controller.close();
      },
    });
    return new Response(stream, { status: 200 });
  }) as typeof fetch;

  try {
    const provider = new OllamaProvider();
    const chunks: string[] = [];
    for await (const chunk of provider.streamAnswer({ userPrompt: "Explain Section 138" })) {
      chunks.push(chunk);
    }
    assert.deepEqual(chunks, ["Section ", "138 ", "applies."]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
