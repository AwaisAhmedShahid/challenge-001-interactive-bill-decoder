import { generateText, stepCountIs } from "ai";
import { getLanguageModel } from "../ai-client";
import { createBillMathTools } from "../math-tools";
import { QA_SYSTEM_PROMPT } from "../prompts";
import type { ExtractedBill } from "../schemas";

export interface AnswerQuestionOptions {
  bill: ExtractedBill;
  question: string;
  imageBuffer?: Buffer;
  mimeType?: string;
  provider?: string;
  modelName?: string;
  apiKey?: string;
  azureEndpoint?: string;
}

export interface AnswerQuestionResponse {
  answer: string;
  toolsUsed: string[];
  provider: string;
  modelName: string;
}

export async function answerBillQuestion(
  options: AnswerQuestionOptions
): Promise<AnswerQuestionResponse> {
  const { model, config } = getLanguageModel({
    provider: options.provider,
    modelName: options.modelName,
    apiKey: options.apiKey,
    azureEndpoint: options.azureEndpoint,
    role: "qa",
  });

  const tools = createBillMathTools(options.bill);

  const billJsonContext = JSON.stringify(
    {
      level1: options.bill.level1,
      extended: options.bill.extended,
    },
    null,
    2
  );

  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "file"; data: Buffer; mediaType: string }
  > = [
    {
      type: "text",
      text: `EXTRACTED BILL DATA (Level 1 + Extended Context):\n${billJsonContext}\n\nCUSTOMER QUESTION:\n${options.question}\n\nInstructions: Answer in plain English grounded strictly in the bill. Use the calculation tools whenever numbers, averages, comparisons, counts, percentages, or estimates are involved.`,
    },
  ];

  if (options.imageBuffer && options.mimeType) {
    userContent.push({
      type: "file",
      data: options.imageBuffer,
      mediaType: options.mimeType,
    });
  }

  const result = await generateText({
    model,
    system: QA_SYSTEM_PROMPT,
    tools,
    stopWhen: stepCountIs(5),
    temperature: 0.1,
    messages: [
      {
        role: "user",
        content: userContent,
      },
    ],
  });

  const toolsUsed = Array.from(
    new Set(
      result.steps.flatMap((s) => s.toolCalls.map((tc) => tc.toolName))
    )
  );

  const text = result.text.trim();
  if (!text) {
    throw new Error("Model returned an empty answer.");
  }

  return {
    answer: text,
    toolsUsed,
    provider: config.provider,
    modelName: config.modelName,
  };
}
