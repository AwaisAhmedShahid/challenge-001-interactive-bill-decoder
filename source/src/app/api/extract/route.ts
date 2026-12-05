import { NextResponse } from "next/server";
import { formatAIErrorMessage, MissingApiKeyError } from "@/lib/ai-client";
import {
  extractBillFromBuffer,
  InvalidBillDocumentError,
} from "@/lib/pipeline/extractBill";

export const runtime = "nodejs";
export const maxDuration = 60;

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a bill image file (.png, .jpg, or .webp)." },
        { status: 400 }
      );
    }

    const mimeType = file.type || "image/png";
    if (!ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
      return NextResponse.json(
        {
          error: `Unsupported file type "${mimeType}". Please upload a PNG, JPG, or WEBP image.`,
        },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "Uploaded image file is empty." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);

    const provider = formData.get("provider")?.toString();
    const modelName = formData.get("modelName")?.toString();
    const apiKey = formData.get("apiKey")?.toString();
    const azureEndpoint = formData.get("azureEndpoint")?.toString();

    const result = await extractBillFromBuffer({
      imageBuffer,
      mimeType,
      fileName: file.name,
      provider: provider || undefined,
      modelName: modelName || undefined,
      apiKey: apiKey || undefined,
      azureEndpoint: azureEndpoint || undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof InvalidBillDocumentError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    const message = formatAIErrorMessage(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
