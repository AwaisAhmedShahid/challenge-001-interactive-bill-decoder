import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { runBatchPipeline } from "../src/lib/pipeline/batchRunner";

// Load .env from source/.env or repo root ../.env
const sourceEnv = path.resolve(process.cwd(), ".env");
const rootEnv = path.resolve(process.cwd(), "..", ".env");
if (fs.existsSync(sourceEnv)) {
  dotenv.config({ path: sourceEnv });
}
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv, override: false });
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const useCache =
    !args.has("--no-cache") &&
    process.env.BATCH_USE_CACHE?.toLowerCase() !== "false";

  const repoRoot = path.resolve(process.cwd(), "..");
  const billsDir =
    process.env.BILLS_DIR ?? path.join(repoRoot, "data", "test", "bills");
  const level1TemplatePath =
    process.env.LEVEL1_TEMPLATE ??
    path.join(repoRoot, "data", "test", "csv", "level1.csv");
  const level2TemplatePath =
    process.env.LEVEL2_TEMPLATE ??
    path.join(repoRoot, "data", "test", "csv", "level2.csv");
  const outputDir =
    process.env.OUTPUT_DIR ?? path.join(repoRoot, "output");
  const cacheDir =
    process.env.CACHE_DIR ?? path.join(repoRoot, ".cache");
  const delayMs =
    Number.parseInt(process.env.BATCH_DELAY_MS ?? "3000", 10) || 3000;

  const extractModel = process.env.MODEL_NAME ?? "gemini-3.5-flash";
  const qaModel = process.env.QA_MODEL_NAME ?? "gemini-3.5-flash-lite";

  console.log("=== Utility Bill Decoder — Batch CSV Generator ===");
  console.log(`Provider:      ${process.env.MODEL_PROVIDER ?? "google"}`);
  console.log(`Extract Model: ${extractModel}`);
  console.log(`Q&A Model:     ${qaModel}`);
  console.log(`Pacing Delay:  ${delayMs}ms between API calls (sequential)`);
  console.log(`Disk Cache:    ${useCache ? cacheDir : "disabled (--no-cache)"}`);
  console.log(`Bills Dir:     ${billsDir}`);
  console.log(`Output Dir:    ${outputDir}`);

  const result = await runBatchPipeline({
    billsDir,
    level1TemplatePath,
    level2TemplatePath,
    outputDir,
    cacheDir,
    useCache,
    delayMs,
    onProgress: (ev) => {
      console.log(`[${ev.stage.toUpperCase()}] ${ev.message}`);
    },
  });

  console.log("=== Batch Complete ===");
  console.log(
    `Level 1 CSV: ${result.level1OutputPath} (${result.billsProcessed} rows)`
  );
  console.log(
    `Level 2 CSV: ${result.level2OutputPath} (${result.questionsAnswered} rows)`
  );
  console.log(
    `Cache Hits:  ${result.cacheHits.extract} extractions, ${result.cacheHits.qa} Q&A answers`
  );
}

main().catch((err) => {
  console.error(
    "Batch generation failed:",
    err instanceof Error ? err.message : err
  );
  process.exit(1);
});
