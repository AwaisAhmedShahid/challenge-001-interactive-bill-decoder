import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { formatAIErrorMessage, MissingApiKeyError } from "@/lib/ai-client";
import { runBatchPipeline } from "@/lib/pipeline/batchRunner";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    if (process.env.VERCEL === "1") {
      return NextResponse.json(
        {
          error:
            "Batch CSV generation (130 sequential calls across data/test/bills) runs locally via `cd source && npm run generate:csvs` because Vercel serverless functions have read-only filesystems and a 60s request timeout. Single-bill decoding and Q&A work live on this deployment.",
        },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const repoRoot = path.resolve(process.cwd(), "..");

    const billsDir =
      typeof body.billsDir === "string" && body.billsDir.trim()
        ? body.billsDir.trim()
        : path.join(repoRoot, "data", "test", "bills");
    const level1TemplatePath =
      typeof body.level1TemplatePath === "string" &&
      body.level1TemplatePath.trim()
        ? body.level1TemplatePath.trim()
        : path.join(repoRoot, "data", "test", "csv", "level1.csv");
    const level2TemplatePath =
      typeof body.level2TemplatePath === "string" &&
      body.level2TemplatePath.trim()
        ? body.level2TemplatePath.trim()
        : path.join(repoRoot, "data", "test", "csv", "level2.csv");
    const outputDir =
      typeof body.outputDir === "string" && body.outputDir.trim()
        ? body.outputDir.trim()
        : path.join(repoRoot, "output");
    const cacheDir = path.join(repoRoot, ".cache");
    const useCache =
      typeof body.useCache === "boolean" ? body.useCache : undefined;
    const delayMs =
      typeof body.delayMs === "number" && Number.isFinite(body.delayMs)
        ? body.delayMs
        : undefined;

    if (!fs.existsSync(billsDir)) {
      return NextResponse.json(
        { error: `Bills directory not found: ${billsDir}` },
        { status: 400 }
      );
    }

    const logs: string[] = [];
    const result = await runBatchPipeline({
      billsDir,
      level1TemplatePath,
      level2TemplatePath,
      outputDir,
      cacheDir,
      useCache,
      delayMs,
      provider: typeof body.provider === "string" ? body.provider : undefined,
      modelName:
        typeof body.modelName === "string" ? body.modelName : undefined,
      qaModelName:
        typeof body.qaModelName === "string" ? body.qaModelName : undefined,
      apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
      azureEndpoint:
        typeof body.azureEndpoint === "string" ? body.azureEndpoint : undefined,
      onProgress: (ev) => {
        logs.push(`[${ev.stage.toUpperCase()}] ${ev.message}`);
      },
    });

    return NextResponse.json({
      ...result,
      logs,
    });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message = formatAIErrorMessage(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
