import fs from "node:fs/promises";
import path from "node:path";
import { generateText, Output } from "ai";
import { getLanguageModel } from "../ai-client";
import { EXTRACTION_SYSTEM_PROMPT } from "../prompts";
import { sanitizeExtractedBill } from "../sanitizer";
import { type ExtractedBill, ExtractedBillSchema } from "../schemas";

export class InvalidBillDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBillDocumentError";
  }
}

export function assertValidElectricityBill(bill: {
  level1: ExtractedBill["level1"];
  extended: {
    document_check?: ExtractedBill["extended"]["document_check"];
  };
}): void {
  const docCheck = bill.extended.document_check;
  if (docCheck && docCheck.is_pakistani_electricity_bill === false) {
    throw new InvalidBillDocumentError(
      docCheck.rejection_reason?.trim() ||
        "This image does not appear to be a KE, LESCO, or IESCO electricity bill. Please upload a valid electricity bill."
    );
  }

  const l1 = bill.level1;
  const hasCoreSignal =
    l1.provider !== null ||
    l1.bill_month !== null ||
    l1.current_bill !== null ||
    l1.units_consumed !== null ||
    l1.payable_within_due_date !== null ||
    l1.charges.length > 0;

  if (!hasCoreSignal) {
    throw new InvalidBillDocumentError(
      "Could not detect any readable KE, LESCO, or IESCO electricity bill details in this image. Please upload a clearer electricity bill."
    );
  }
}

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
    : "Analyze the uploaded image.";

  const result = await generateText({
    model,
    system: EXTRACTION_SYSTEM_PROMPT,
    output: Output.object({ schema: ExtractedBillSchema }),
    temperature: 0,
    maxOutputTokens: config.provider === "openrouter" ? 4000 : 16384,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `${hint}\nFirst verify whether this is a Pakistani electricity bill (KE, LESCO, or IESCO) in extended.document_check. If valid, extract the strict Level 1 JSON fields and Extended Context fields without any personal identifiers.`,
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
  assertValidElectricityBill(sanitized);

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
