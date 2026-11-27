/**
 * Deterministic, dependency-free "local" embedding provider.
 *
 * Purpose: let the whole pipeline (index -> store -> cosine search) run offline
 * for development and tests, without an API key or network access. It is a
 * bag-of-words hashing embedding (signed FNV-1a), so it only matches on shared
 * literal tokens — real semantic matching still comes from OpenAI.
 *
 * Same contract as the OpenAI provider: { name, dimensions, embed, embedOne }.
 */
const DIMENSIONS = 256;

function fnv1a(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function tokenize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .split(" ")
    .filter((token) => token.length > 1);
}

function embedText(text) {
  const vector = new Array(DIMENSIONS).fill(0);

  for (const token of tokenize(text)) {
    const hash = fnv1a(token);
    const index = hash % DIMENSIONS;
    // Signed hashing keeps unrelated collisions from inflating similarity.
    vector[index] += (hash >>> 31) & 1 ? -1 : 1;
  }

  let norm = 0;
  for (const value of vector) norm += value * value;
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < vector.length; i += 1) vector[i] /= norm;
  }
  return vector;
}

function createLocalProvider() {
  return {
    name: "local:hashing-256",
    dimensions: DIMENSIONS,
    async embed(texts) {
      return texts.map(embedText);
    },
    async embedOne(text) {
      return embedText(text);
    },
  };
}

module.exports = createLocalProvider;
