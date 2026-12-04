import fs from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { formatAIErrorMessage } from "../ai-client";
import { LEVEL1_PROMPT_VERSION, LEVEL2_PROMPT_VERSION } from "../prompts";
import { type ExtractedBill, ExtractedBillSchema } from "../schemas";
import { answerBillQuestion } from "./answerQuestion";
import { detectMimeType, extractBillFromBuffer } from "./extractBill";

export interface BatchOptions {
  billsDir: string;
  level1TemplatePath: string;
  level2TemplatePath: string;
  outputDir: string;
  cacheDir?: string;
  useCache?: boolean;
  delayMs?: number;
  onProgress?: (event: {
    stage: "extract" | "qa" | "write" | "done";
    billId?: string;
    questionId?: string;
    cached?: boolean;
    message: string;
  }) => void;
  provider?: string;
  modelName?: string;
  qaModelName?: string;
  apiKey?: string;
  azureEndpoint?: string;
}

export interface BatchResult {
  level1OutputPath: string;
  level2OutputPath: string;
  billsProcessed: number;
  questionsAnswered: number;
  cacheHits: { extract: number; qa: number };
  errors: Array<{ billId: string; questionId?: string; error: string }>;
}

interface Level1Row {
  bill_id: string;
  json: string;
}

interface Level2Row {
  bill_id: string;
  question_id: string;
  question: string;
  answer: string;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isRateLimitError(err: unknown): boolean {
  const formatted = formatAIErrorMessage(err);
  const msg = `${err instanceof Error ? err.message : String(err)} ${formatted}`;
  const status =
    typeof err === "object" && err !== null && "statusCode" in err
      ? (err as { statusCode?: unknown }).statusCode
      : typeof err === "object" &&
          err !== null &&
          "lastError" in err &&
          typeof (err as { lastError?: unknown }).lastError === "object" &&
          (err as { lastError?: { statusCode?: unknown } }).lastError !== null
        ? (err as { lastError: { statusCode?: unknown } }).lastError.statusCode
        : undefined;
  return (
    status === 429 ||
    /\b429\b|RESOURCE_EXHAUSTED|rate[\s_-]?limit|too many requests|quota/i.test(
      msg
    )
  );
}

async function findBillImage(
  billsDir: string,
  billId: string
): Promise<string> {
  const extensions = [".png", ".jpg", ".jpeg", ".webp", ".PNG", ".JPG", ".JPEG"];
  for (const ext of extensions) {
    const candidate = path.join(/*turbopackIgnore: true*/ billsDir, `${billId}${ext}`);
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // continue checking extensions
    }
  }
  throw new Error(`No image found for bill_id "${billId}" in ${billsDir}`);
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  options?: { rateLimitBaseDelayMs?: number; transientBaseDelayMs?: number }
): Promise<T> {
  const rateLimitBase = options?.rateLimitBaseDelayMs ?? 10_000;
  const transientBase = options?.transientBaseDelayMs ?? 2_000;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isNonRetryable =
        err instanceof Error &&
        (err.name === "MissingApiKeyError" ||
          err.name === "InvalidBillDocumentError");
      if (isNonRetryable || attempt === retries) {
        throw err;
      }
      const is429 = isRateLimitError(err);
      const baseDelay = is429 ? rateLimitBase : transientBase;
      const delay = baseDelay * Math.pow(2, attempt); // 10s -> 20s -> 40s for 429
      console.warn(
        `[retry ${attempt + 1}/${retries}] ${is429 ? "Rate limit (429)" : "Transient error"}: ${msg}. Waiting ${Math.round(delay / 1000)}s before retry...`
      );
      await sleep(delay);
    }
  }
  throw lastErr;
}

async function readCachedExtraction(
  cacheDir: string,
  billId: string
): Promise<ExtractedBill | null> {
  const cachePath = path.join(
    /*turbopackIgnore: true*/ cacheDir,
    "extract",
    `${billId}.json`
  );
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ cachePath, "utf8");
    const parsed = JSON.parse(raw) as {
      promptVersion?: string;
      bill?: unknown;
    };
    if (parsed.promptVersion !== LEVEL1_PROMPT_VERSION) return null;
    const validated = ExtractedBillSchema.safeParse(parsed.bill);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

async function writeCachedExtraction(
  cacheDir: string,
  billId: string,
  bill: ExtractedBill
): Promise<void> {
  const dir = path.join(/*turbopackIgnore: true*/ cacheDir, "extract");
  await fs.mkdir(dir, { recursive: true });
  const cachePath = path.join(/*turbopackIgnore: true*/ dir, `${billId}.json`);
  await fs.writeFile(
    cachePath,
    JSON.stringify(
      {
        promptVersion: LEVEL1_PROMPT_VERSION,
        cachedAt: new Date().toISOString(),
        bill,
      },
      null,
      2
    ),
    "utf8"
  );
}

async function readCachedAnswer(
  cacheDir: string,
  billId: string,
  questionId: string,
  question: string
): Promise<string | null> {
  const cachePath = path.join(
    /*turbopackIgnore: true*/ cacheDir,
    "qa",
    `${billId}__${questionId}.json`
  );
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ cachePath, "utf8");
    const parsed = JSON.parse(raw) as {
      promptVersion?: string;
      question?: string;
      answer?: string;
    };
    if (
      parsed.promptVersion === LEVEL2_PROMPT_VERSION &&
      parsed.question === question &&
      typeof parsed.answer === "string" &&
      parsed.answer.trim().length > 0
    ) {
      return parsed.answer;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeCachedAnswer(
  cacheDir: string,
  billId: string,
  questionId: string,
  question: string,
  answer: string
): Promise<void> {
  const dir = path.join(/*turbopackIgnore: true*/ cacheDir, "qa");
  await fs.mkdir(dir, { recursive: true });
  const cachePath = path.join(
    /*turbopackIgnore: true*/ dir,
    `${billId}__${questionId}.json`
  );
  await fs.writeFile(
    cachePath,
    JSON.stringify(
      {
        promptVersion: LEVEL2_PROMPT_VERSION,
        cachedAt: new Date().toISOString(),
        question,
        answer,
      },
      null,
      2
    ),
    "utf8"
  );
}

export async function runBatchPipeline(
  options: BatchOptions
): Promise<BatchResult> {
  const useCache =
    options.useCache ??
    (process.env.BATCH_USE_CACHE?.toLowerCase() !== "false");
  const cacheDir =
    options.cacheDir ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".cache");
  const delayMs =
    options.delayMs ??
    (Number.parseInt(process.env.BATCH_DELAY_MS ?? "3000", 10) || 3000);

  const level1Raw = await fs.readFile(/*turbopackIgnore: true*/ options.level1TemplatePath, "utf8");
  const level2Raw = await fs.readFile(/*turbopackIgnore: true*/ options.level2TemplatePath, "utf8");

  const level1Rows = parse(level1Raw, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as Level1Row[];

  const level2Rows = parse(level2Raw, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as Level2Row[];

  const billCache = new Map<
    string,
    { extracted: ExtractedBill; imageBuffer: Buffer; mimeType: string }
  >();
  const cacheHits = { extract: 0, qa: 0 };
  const errors: Array<{ billId: string; questionId?: string; error: string }> =
    [];
  let madeApiCallPreviously = false;

  // 1. Sequentially extract all bills listed in level1.csv template
  const updatedLevel1: Level1Row[] = [];
  for (const row of level1Rows) {
    const billId = row.bill_id.trim();
    const imagePath = await findBillImage(options.billsDir, billId);
    const imageBuffer = await fs.readFile(/*turbopackIgnore: true*/ imagePath);
    const mimeType = detectMimeType(imagePath);

    let extractedBill: ExtractedBill | null = useCache
      ? await readCachedExtraction(cacheDir, billId)
      : null;

    if (extractedBill) {
      cacheHits.extract += 1;
      options.onProgress?.({
        stage: "extract",
        billId,
        cached: true,
        message: `[CACHE HIT] Loaded Level 1 extraction for ${billId}`,
      });
    } else {
      if (madeApiCallPreviously && delayMs > 0) {
        await sleep(delayMs);
      }
      options.onProgress?.({
        stage: "extract",
        billId,
        cached: false,
        message: `Extracting Level 1 & Extended Context for ${billId}...`,
      });

      const extractedResult = await withRetry(() =>
        extractBillFromBuffer({
          imageBuffer,
          mimeType,
          fileName: path.basename(imagePath),
          provider: options.provider,
          modelName: options.modelName,
          apiKey: options.apiKey,
          azureEndpoint: options.azureEndpoint,
        })
      );
      extractedBill = extractedResult.bill;
      madeApiCallPreviously = true;

      if (useCache) {
        await writeCachedExtraction(cacheDir, billId, extractedBill);
      }
    }

    billCache.set(billId, {
      extracted: extractedBill,
      imageBuffer,
      mimeType,
    });

    updatedLevel1.push({
      bill_id: billId,
      json: JSON.stringify(extractedBill.level1),
    });
  }

  // 2. Sequentially answer every row in level2.csv template using the exact shared answerBillQuestion
  const updatedLevel2: Level2Row[] = [];
  for (const row of level2Rows) {
    const billId = row.bill_id.trim();
    const questionId = row.question_id.trim();
    const question = row.question;

    let cachedBill = billCache.get(billId);
    if (!cachedBill) {
      const imagePath = await findBillImage(options.billsDir, billId);
      const imageBuffer = await fs.readFile(/*turbopackIgnore: true*/ imagePath);
      const mimeType = detectMimeType(imagePath);

      let extractedBill: ExtractedBill | null = useCache
        ? await readCachedExtraction(cacheDir, billId)
        : null;

      if (!extractedBill) {
        if (madeApiCallPreviously && delayMs > 0) {
          await sleep(delayMs);
        }
        const extractedResult = await withRetry(() =>
          extractBillFromBuffer({
            imageBuffer,
            mimeType,
            fileName: path.basename(imagePath),
            provider: options.provider,
            modelName: options.modelName,
            apiKey: options.apiKey,
            azureEndpoint: options.azureEndpoint,
          })
        );
        extractedBill = extractedResult.bill;
        madeApiCallPreviously = true;
        if (useCache) {
          await writeCachedExtraction(cacheDir, billId, extractedBill);
        }
      } else {
        cacheHits.extract += 1;
      }

      cachedBill = { extracted: extractedBill, imageBuffer, mimeType };
      billCache.set(billId, cachedBill);
    }

    const cachedAnswer = useCache
      ? await readCachedAnswer(cacheDir, billId, questionId, question)
      : null;

    if (cachedAnswer) {
      cacheHits.qa += 1;
      options.onProgress?.({
        stage: "qa",
        billId,
        questionId,
        cached: true,
        message: `[CACHE HIT] ${billId} ${questionId}`,
      });
      updatedLevel2.push({
        bill_id: billId,
        question_id: questionId,
        question,
        answer: cachedAnswer.replace(/\r?\n+/g, " ").trim(),
      });
      continue;
    }

    if (madeApiCallPreviously && delayMs > 0) {
      await sleep(delayMs);
    }

    options.onProgress?.({
      stage: "qa",
      billId,
      questionId,
      cached: false,
      message: `Answering ${billId} ${questionId}...`,
    });

    try {
      const qaResult = await withRetry(() =>
        answerBillQuestion({
          bill: cachedBill.extracted,
          question,
          imageBuffer: cachedBill.imageBuffer,
          mimeType: cachedBill.mimeType,
          provider: options.provider,
          modelName: options.qaModelName,
          apiKey: options.apiKey,
          azureEndpoint: options.azureEndpoint,
        })
      );
      madeApiCallPreviously = true;

      const cleanAnswer = qaResult.answer.replace(/\r?\n+/g, " ").trim();
      if (useCache) {
        await writeCachedAnswer(
          cacheDir,
          billId,
          questionId,
          question,
          cleanAnswer
        );
      }

      updatedLevel2.push({
        bill_id: billId,
        question_id: questionId,
        question,
        answer: cleanAnswer,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ billId, questionId, error: msg });
      throw err;
    }
  }

  // 3. Serialize strictly via csv-stringify (UTF-8, RFC-4180)
  await fs.mkdir(options.outputDir, { recursive: true });
  const level1OutputPath = path.join(/*turbopackIgnore: true*/ options.outputDir, "level1.csv");
  const level2OutputPath = path.join(/*turbopackIgnore: true*/ options.outputDir, "level2.csv");

  const level1Csv = stringify(updatedLevel1, {
    header: true,
    columns: ["bill_id", "json"],
  });
  const level2Csv = stringify(updatedLevel2, {
    header: true,
    columns: ["bill_id", "question_id", "question", "answer"],
  });

  await fs.writeFile(level1OutputPath, level1Csv, "utf8");
  await fs.writeFile(level2OutputPath, level2Csv, "utf8");

  options.onProgress?.({
    stage: "done",
    message: `Generated ${updatedLevel1.length} Level 1 rows and ${updatedLevel2.length} Level 2 rows (cache hits: ${cacheHits.extract} extract, ${cacheHits.qa} Q&A).`,
  });

  return {
    level1OutputPath,
    level2OutputPath,
    billsProcessed: updatedLevel1.length,
    questionsAnswered: updatedLevel2.length,
    cacheHits,
    errors,
  };
}
