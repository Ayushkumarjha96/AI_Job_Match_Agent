const embeddingService = require("../services/embeddingService");

/**
 * Backfill / refresh embeddings.
 *
 *   npm run embed:index                     # index jobs + profiles (skip unchanged)
 *   npm run embed:index -- --target=jobs    # only jobs
 *   npm run embed:index -- --force          # re-embed everything, ignore hashes
 *
 * Requires a configured embedding provider (OPENAI_API_KEY, or
 * EMBEDDING_PROVIDER=local for an offline run).
 */
async function main() {
  const force = process.argv.includes("--force");
  const targetArg = process.argv.find((arg) => arg.startsWith("--target="));
  const target = targetArg ? targetArg.split("=")[1] : "all";

  const results = [];
  if (target === "jobs" || target === "all") {
    results.push(await embeddingService.indexAllJobs({ force }));
  }
  if (target === "profiles" || target === "all") {
    results.push(await embeddingService.indexAllProfiles({ force }));
  }

  for (const result of results) {
    console.log(
      `[${result.ownerType}] model=${result.model} total=${result.total} ` +
        `embedded=${result.embedded} skipped=${result.skipped}`,
    );
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`Embedding index failed: ${error.message}`);
    process.exit(1);
  });
