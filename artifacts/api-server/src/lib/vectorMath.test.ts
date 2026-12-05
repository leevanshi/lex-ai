import test from "node:test";
import assert from "node:assert/strict";
import { normalizeVectorDimensions, TARGET_EMBEDDING_DIMENSIONS } from "./ai/vectorMath.ts";

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

test("normalizeVectorDimensions pads 768-dim Gemini/Ollama vectors to 1536 while preserving cosine similarity", () => {
  const a768 = Array.from({ length: 768 }, (_, i) => Math.sin(i + 1));
  const b768 = Array.from({ length: 768 }, (_, i) => Math.cos(i + 1));

  const origCos = cosine(a768, b768);
  const a1536 = normalizeVectorDimensions(a768);
  const b1536 = normalizeVectorDimensions(b768);

  assert.equal(a1536.length, TARGET_EMBEDDING_DIMENSIONS);
  assert.equal(b1536.length, TARGET_EMBEDDING_DIMENSIONS);
  assert.ok(Math.abs(origCos - cosine(a1536, b1536)) < 1e-12);
});

test("normalizeVectorDimensions truncates and L2-normalizes oversized vectors", () => {
  const large = Array.from({ length: 3072 }, () => 2);
  const normalized = normalizeVectorDimensions(large);

  assert.equal(normalized.length, TARGET_EMBEDDING_DIMENSIONS);
  const norm = Math.sqrt(normalized.reduce((sum, x) => sum + x * x, 0));
  assert.ok(Math.abs(norm - 1) < 1e-9);
});
