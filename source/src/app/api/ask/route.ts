import { NextResponse } from "next/server";
import { z } from "zod";
import { formatAIErrorMessage, MissingApiKeyError } from "@/lib/ai-client";
import { answerBillQuestion } from "@/lib/pipeline/answerQuestion";
import { ExtractedBillSchema } from "@/lib/schemas";

export const runtime = "nodejs";

const AskRequestSchema = z.object({
  bill: ExtractedBillSchema,
  question: z.string().trim().min(1, "Please enter a question."),
  imageBase64: z.string().optional(),
  mimeType: z.string().optional(),
  provider: z.string().optional(),
  modelName: z.string().optional(),
  apiKey: z.string().optional(),
  azureEndpoint: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = AskRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid Q&A request payload.",
        },
        { status: 400 }
      );
    }

    const {
      bill,
      question,
      imageBase64,
      mimeType,
      provider,
      modelName,
      apiKey,
      azureEndpoint,
    } = parsed.data;

    let imageBuffer: Buffer | undefined;
    if (imageBase64) {
      const base64Body = imageBase64.includes(",")
        ? imageBase64.split(",")[1]
        : imageBase64;
      imageBuffer = Buffer.from(base64Body, "base64");
    }

    const result = await answerBillQuestion({
      bill,
      question,
      imageBuffer,
      mimeType,
      provider,
      modelName,
      apiKey,
      azureEndpoint,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message = formatAIErrorMessage(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
