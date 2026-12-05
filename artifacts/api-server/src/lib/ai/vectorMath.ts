export const TARGET_EMBEDDING_DIMENSIONS = 1536;

/**
 * Ensures any embedding provider's output matches the fixed pgvector(1536) column width.
 * Zero-padding preserves exact cosine similarity for shorter vectors (e.g. 768-dim Gemini/Ollama).
 */
export function normalizeVectorDimensions(
  vector: number[],
  targetDim: number = TARGET_EMBEDDING_DIMENSIONS
): number[] {
  if (vector.length === targetDim) {
    return vector;
  }

  if (vector.length < targetDim) {
    const padded = new Array<number>(targetDim).fill(0);
    for (let i = 0; i < vector.length; i++) {
      padded[i] = vector[i];
    }
    return padded;
  }

  const truncated = vector.slice(0, targetDim);
  let normSq = 0;
  for (const val of truncated) {
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) return truncated;
  return truncated.map((val) => val / norm);
}
