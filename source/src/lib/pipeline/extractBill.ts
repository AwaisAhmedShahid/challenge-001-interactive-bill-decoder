import fs from "node:fs/promises";
import path from "node:path";
import { generateText, Output } from "ai";
import { getLanguageModel } from "../ai-client";
import { EXTRACTION_SYSTEM_PROMPT } from "../prompts";
import { sanitizeExtractedBill } from "../sanitizer";
import { type ExtractedBill, ExtractedBillSchema } from "../schemas";

export interface ExtractBillOptions {
  imageBuffer: Buffer;
  mimeType: string;
  fileName?: string;
  provider?: string;
  modelName?: string;
  apiKey?: string;
  azureEndpoint?: string;
}

export interface ExtractBillResponse {
  bill: ExtractedBill;
  provider: string;
  modelName: string;
}

export function detectMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "image/png";
}

export async function extractBillFromBuffer(
  options: ExtractBillOptions
): Promise<ExtractBillResponse> {
  const { model, config } = getLanguageModel({
    provider: options.provider,
    modelName: options.modelName,
    apiKey: options.apiKey,
    azureEndpoint: options.azureEndpoint,
    role: "extract",
  });

  const hint = options.fileName
    ? `File name hint (note: KESC_* corresponds to provider "KE"): ${options.fileName}`
    : "Analyze the uploaded Pakistani electricity bill image.";

  const result = await generateText({
    model,
    system: EXTRACTION_SYSTEM_PROMPT,
    output: Output.object({ schema: ExtractedBillSchema }),
    temperature: 0,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `${hint}\nExtract the strict Level 1 JSON fields and the Extended Context fields. Do not include any personal identifiers.`,
          },
          {
            type: "file",
            data: options.imageBuffer,
            mediaType: options.mimeType,
          },
        ],
      },
    ],
  });

  const sanitized = sanitizeExtractedBill(result.output);
  return {
    bill: sanitized,
    provider: config.provider,
    modelName: config.modelName,
  };
}

export async function extractBillFromFile(
  filePath: string,
  overrides?: {
    provider?: string;
    modelName?: string;
    apiKey?: string;
    azureEndpoint?: string;
  }
): Promise<ExtractBillResponse> {
  const imageBuffer = await fs.readFile(filePath);
  const mimeType = detectMimeType(filePath);
  return extractBillFromBuffer({
    imageBuffer,
    mimeType,
    fileName: path.basename(filePath),
    ...overrides,
  });
}
