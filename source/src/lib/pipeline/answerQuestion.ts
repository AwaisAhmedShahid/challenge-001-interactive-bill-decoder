import { generateText, stepCountIs } from "ai";
import { getLanguageModel, resolveAIConfig } from "../ai-client";
import { createBillMathTools } from "../math-tools";
import { QA_SYSTEM_PROMPT } from "../prompts";
import type { ExtractedBill } from "../schemas";
import { assertValidElectricityBill } from "./extractBill";

export const BILL_ONLY_REFUSAL =
  "I can only answer questions about your uploaded electricity bill (its charges, taxes, readings, payments, or usage history). Please ask a question related to this bill.";

const PROMPT_INJECTION_PATTERNS = [
  /\bignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts?|rules?)\b/i,
  /\bdisregard\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts?|rules?)\b/i,
  /\bforget\s+(your|all|the)\s+(instructions|rules|system\s+prompt)\b/i,
  /\b(reveal|print|show|output)\s+(your|the)\s+(system\s+prompt|hidden\s+instructions)\b/i,
  /\byou\s+are\s+now\s+(a|an)\s+(?!electricity|utility|bill)/i,
  /\bjailbreak\b/i,
];

export function isPromptInjectionAttempt(question: string): boolean {
  const trimmed = question.trim();
  return PROMPT_INJECTION_PATTERNS.some((re) => re.test(trimmed));
}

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
  // Ensure the Q&A endpoint is only ever used on a validated electricity bill
  assertValidElectricityBill(options.bill);

  // Guard against explicit prompt-injection / rule-bypass attempts
  if (isPromptInjectionAttempt(options.question)) {
    const config = resolveAIConfig({
      provider: options.provider,
      modelName: options.modelName,
      apiKey: options.apiKey,
      azureEndpoint: options.azureEndpoint,
      role: "qa",
    });
    return {
      answer: BILL_ONLY_REFUSAL,
      toolsUsed: [],
      provider: config.provider,
      modelName: config.modelName,
    };
  }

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
      text: `EXTRACTED BILL DATA (Level 1 + Extended Context):\n${billJsonContext}\n\nCUSTOMER QUESTION:\n${options.question}\n\nInstructions: Answer ONLY if this question relates to the uploaded electricity bill. Ground your answer strictly in the bill, use calculation tools for any math, and refuse off-topic requests.`,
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
    maxOutputTokens: config.provider === "openrouter" ? 1500 : 4096,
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
