import { createAnthropic } from "@ai-sdk/anthropic";
import { createAzure } from "@ai-sdk/azure";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type SupportedProvider =
  | "openrouter"
  | "google"
  | "azure"
  | "openai"
  | "anthropic";

export type ModelRole = "extract" | "qa";

export interface ProviderMetadata {
  id: SupportedProvider;
  label: string;
  shortLabel: string;
  envKeyName: string;
  defaultExtractModel: string;
  defaultQaModel: string;
  suggestedModels: string[];
  requiresEndpoint?: boolean;
}

export const ALLOWED_MODEL_SLUGS = [
  "claude-haiku-4-5",
  "claude-haiku-4.5",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash",
  "gemini-3.1-flash-lite",
  "gpt-4.1-mini",
  "gpt-5-mini",
] as const;

export function isAllowedChallengeModel(modelName: string): boolean {
  const normalized = modelName
    .trim()
    .toLowerCase()
    .replace(/^(google|openai|anthropic)\//, "")
    .replace(/:free$|:batch$/, "");
  return (ALLOWED_MODEL_SLUGS as readonly string[]).includes(normalized);
}

export const PROVIDER_CATALOG: ProviderMetadata[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    shortLabel: "OpenRouter",
    envKeyName: "OPENROUTER_API_KEY",
    defaultExtractModel: "google/gemini-3.5-flash",
    defaultQaModel: "google/gemini-3.5-flash-lite",
    suggestedModels: [
      "google/gemini-3.5-flash",
      "google/gemini-3.5-flash-lite",
      "google/gemini-3.1-flash-lite",
      "openai/gpt-4.1-mini",
      "openai/gpt-5-mini",
      "anthropic/claude-haiku-4.5",
    ],
  },
  {
    id: "google",
    label: "Google Gemini",
    shortLabel: "Gemini",
    envKeyName: "GEMINI_API_KEY",
    defaultExtractModel: "gemini-3.5-flash",
    defaultQaModel: "gemini-3.5-flash-lite",
    suggestedModels: [
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash",
      "gemini-3.1-flash-lite",
    ],
  },
  {
    id: "azure",
    label: "Azure OpenAI",
    shortLabel: "Azure",
    envKeyName: "AZURE_OPENAI_API_KEY",
    defaultExtractModel: "gpt-4.1-mini",
    defaultQaModel: "gpt-5-mini",
    suggestedModels: ["gpt-4.1-mini", "gpt-5-mini"],
    requiresEndpoint: true,
  },
  {
    id: "openai",
    label: "OpenAI",
    shortLabel: "OpenAI",
    envKeyName: "OPENAI_API_KEY",
    defaultExtractModel: "gpt-4.1-mini",
    defaultQaModel: "gpt-5-mini",
    suggestedModels: ["gpt-4.1-mini", "gpt-5-mini"],
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    shortLabel: "Claude",
    envKeyName: "ANTHROPIC_API_KEY",
    defaultExtractModel: "claude-haiku-4-5",
    defaultQaModel: "claude-haiku-4-5",
    suggestedModels: ["claude-haiku-4-5"],
  },
];

export class MissingApiKeyError extends Error {
  constructor(provider: SupportedProvider, detail?: string) {
    const meta = PROVIDER_CATALOG.find((p) => p.id === provider);
    const keyHint = meta?.envKeyName ?? "API_KEY";
    super(
      detail ??
        `Missing or placeholder API key for provider "${provider}". Set ${keyHint} (or API_KEY when ${provider} is active) in source/.env, or enter a session key in Model Settings.`
    );
    this.name = "MissingApiKeyError";
  }
}

/**
 * Unwraps AI SDK RetryError / APICallError to extract the real HTTP status and upstream message.
 */
export function formatAIErrorMessage(err: unknown): string {
  if (!err) return "Unknown AI error.";
  const visited = new Set<unknown>();
  let current: unknown = err;

  while (current && typeof current === "object" && !visited.has(current)) {
    visited.add(current);
    const obj = current as Record<string, unknown>;
    if (obj.lastError) {
      current = obj.lastError;
      continue;
    }
    if (typeof obj.responseBody === "string" && obj.responseBody.trim()) {
      try {
        const parsed = JSON.parse(obj.responseBody) as {
          error?: {
            message?: string;
            code?: number | string;
            metadata?: { raw?: string };
          };
        };
        const rawMeta = parsed.error?.metadata?.raw;
        const msg = parsed.error?.message;
        const code = parsed.error?.code ?? obj.statusCode;
        if (rawMeta) {
          return `${code ? `[${code}] ` : ""}${rawMeta}`;
        }
        if (msg) {
          return `${code ? `[${code}] ` : ""}${msg}`;
        }
      } catch {
        // fallback below
      }
    }
    break;
  }

  return err instanceof Error ? err.message : String(err);
}

export interface AIConfig {
  provider: SupportedProvider;
  modelName: string;
  apiKey: string;
  azureEndpoint?: string;
}

export interface AIConfigOverrides {
  provider?: string;
  modelName?: string;
  apiKey?: string;
  azureEndpoint?: string;
  role?: ModelRole;
}

function isPlaceholderValue(val: string | undefined): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  return (
    !trimmed ||
    trimmed === "your-api-key-here" ||
    trimmed === "your-google-ai-studio-key" ||
    trimmed.startsWith("your-") ||
    trimmed === "changeme"
  );
}

export function resolveProvider(raw?: string): SupportedProvider {
  const val = (raw ?? process.env.MODEL_PROVIDER ?? "google")
    .trim()
    .toLowerCase();
  if (val === "google" || val === "gemini") return "google";
  if (val === "openai") return "openai";
  if (val === "anthropic" || val === "claude") return "anthropic";
  if (val === "openrouter") return "openrouter";
  if (val === "azure" || val === "azure-openai") return "azure";
  throw new Error(
    `Unsupported MODEL_PROVIDER "${val}". Supported values: openrouter, google, azure, openai, anthropic.`
  );
}

function getProviderEnvModel(
  provider: SupportedProvider,
  role: ModelRole
): string | undefined {
  const map: Record<SupportedProvider, { extract?: string; qa?: string }> = {
    google: {
      extract: process.env.GOOGLE_MODEL_NAME,
      qa: process.env.GOOGLE_QA_MODEL_NAME,
    },
    openrouter: {
      extract: process.env.OPENROUTER_MODEL_NAME,
      qa: process.env.OPENROUTER_QA_MODEL_NAME,
    },
    azure: {
      extract:
        process.env.AZURE_MODEL_NAME ?? process.env.AZURE_OPENAI_DEPLOYMENT,
      qa: process.env.AZURE_QA_MODEL_NAME,
    },
    openai: {
      extract: process.env.OPENAI_MODEL_NAME,
      qa: process.env.OPENAI_QA_MODEL_NAME,
    },
    anthropic: {
      extract: process.env.ANTHROPIC_MODEL_NAME,
      qa: process.env.ANTHROPIC_QA_MODEL_NAME,
    },
  };

  if (role === "qa") {
    return map[provider].qa?.trim() || map[provider].extract?.trim();
  }
  return map[provider].extract?.trim();
}

function getProviderEnvKeys(
  provider: SupportedProvider,
  allowGenericApiKey: boolean
): Array<string | undefined> {
  const specific: Record<SupportedProvider, Array<string | undefined>> = {
    google: [
      process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      process.env.GEMINI_API_KEY,
    ],
    openrouter: [process.env.OPENROUTER_API_KEY],
    azure: [process.env.AZURE_OPENAI_API_KEY, process.env.AZURE_API_KEY],
    openai: [process.env.OPENAI_API_KEY],
    anthropic: [process.env.ANTHROPIC_API_KEY],
  };

  return allowGenericApiKey
    ? [...specific[provider], process.env.API_KEY]
    : specific[provider];
}

function getEnvAzureEndpoint(): string | undefined {
  const raw =
    process.env.AZURE_OPENAI_ENDPOINT ??
    process.env.AZURE_RESOURCE_NAME ??
    process.env.AZURE_BASE_URL;
  return isPlaceholderValue(raw) ? undefined : raw?.trim();
}

export function resolveAIConfig(overrides?: AIConfigOverrides): AIConfig {
  const envDefaultProvider = resolveProvider(process.env.MODEL_PROVIDER);
  const provider = resolveProvider(overrides?.provider);
  const role: ModelRole = overrides?.role ?? "extract";
  const isSameAsEnvProvider = provider === envDefaultProvider;

  const meta = PROVIDER_CATALOG.find((p) => p.id === provider)!;

  // Only inherit global MODEL_NAME / QA_MODEL_NAME if we're using the env default provider;
  // otherwise use provider-specific env vars or the provider's built-in defaults.
  const providerSpecificEnvModel = getProviderEnvModel(provider, role);
  const globalEnvModel = isSameAsEnvProvider
    ? role === "qa"
      ? process.env.QA_MODEL_NAME?.trim() || process.env.MODEL_NAME?.trim()
      : process.env.MODEL_NAME?.trim()
    : undefined;

  const modelName =
    overrides?.modelName?.trim() ||
    providerSpecificEnvModel ||
    globalEnvModel ||
    (role === "qa" ? meta.defaultQaModel : meta.defaultExtractModel);

  if (
    process.env.ALLOW_UNLISTED_MODELS !== "true" &&
    !isAllowedChallengeModel(modelName)
  ) {
    throw new Error(
      `Model "${modelName}" is not on the challenge allowed model list (claude-haiku-4-5, gemini-3.5-flash, gemini-3.5-flash-lite, gemini-3.1-flash, gemini-3.1-flash-lite, gpt-4.1-mini, gpt-5-mini).`
    );
  }

  const candidateKeys = [
    overrides?.apiKey,
    ...getProviderEnvKeys(provider, isSameAsEnvProvider),
  ];

  const validKey = candidateKeys.find((k) => !isPlaceholderValue(k));
  if (!validKey) {
    throw new MissingApiKeyError(provider);
  }

  const azureEndpoint =
    provider === "azure"
      ? overrides?.azureEndpoint?.trim() || getEnvAzureEndpoint()
      : undefined;

  if (provider === "azure" && !azureEndpoint) {
    throw new MissingApiKeyError(
      "azure",
      "Missing Azure OpenAI resource/endpoint. Set AZURE_RESOURCE_NAME or AZURE_OPENAI_ENDPOINT in source/.env (or enter it in Model Settings)."
    );
  }

  return {
    provider,
    modelName,
    apiKey: validKey.trim(),
    azureEndpoint,
  };
}

function buildAzureModel(config: AIConfig): LanguageModel {
  const endpoint = config.azureEndpoint?.trim() ?? "";
  const apiVersion = process.env.AZURE_OPENAI_API_VERSION?.trim() || undefined;

  const resourceMatch = endpoint.match(
    /^https?:\/\/([a-z0-9-]+)\.openai\.azure\.com/i
  );

  if (!endpoint.startsWith("http")) {
    const azure = createAzure({
      apiKey: config.apiKey,
      resourceName: endpoint,
      ...(apiVersion ? { apiVersion } : {}),
    });
    return azure.chat(config.modelName);
  }

  if (resourceMatch && !endpoint.includes("/openai")) {
    const azure = createAzure({
      apiKey: config.apiKey,
      resourceName: resourceMatch[1],
      ...(apiVersion ? { apiVersion } : {}),
    });
    return azure.chat(config.modelName);
  }

  const normalizedBase = endpoint.replace(/\/+$/, "");
  const azure = createAzure({
    apiKey: config.apiKey,
    baseURL: normalizedBase,
    ...(apiVersion ? { apiVersion } : {}),
  });
  return azure.chat(config.modelName);
}

export function getLanguageModel(overrides?: AIConfigOverrides): {
  model: LanguageModel;
  config: AIConfig;
} {
  const config = resolveAIConfig(overrides);

  switch (config.provider) {
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
      return { model: google(config.modelName), config };
    }
    case "openai": {
      const openai = createOpenAI({ apiKey: config.apiKey });
      return { model: openai(config.modelName), config };
    }
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      return { model: anthropic(config.modelName), config };
    }
    case "openrouter": {
      const openrouter = createOpenAI({
        apiKey: config.apiKey,
        baseURL:
          process.env.OPENROUTER_BASE_URL?.trim() ||
          "https://openrouter.ai/api/v1",
      });
      return { model: openrouter.chat(config.modelName), config };
    }
    case "azure": {
      return { model: buildAzureModel(config), config };
    }
  }
}

export interface ProviderStatusInfo extends ProviderMetadata {
  configured: boolean;
  endpointConfigured: boolean;
  effectiveExtractModel: string;
  effectiveQaModel: string;
}

/**
 * Returns non-secret provider configuration status for the UI selector.
 */
export function getProviderStatuses(): {
  activeProvider: SupportedProvider;
  providers: ProviderStatusInfo[];
} {
  const activeProvider = resolveProvider(process.env.MODEL_PROVIDER);
  const envEndpoint = getEnvAzureEndpoint();

  const providers: ProviderStatusInfo[] = PROVIDER_CATALOG.map((meta) => {
    const isEnvActive = meta.id === activeProvider;
    const keys = getProviderEnvKeys(meta.id, isEnvActive);
    const hasKey = keys.some((k) => !isPlaceholderValue(k));
    const endpointConfigured = meta.requiresEndpoint ? Boolean(envEndpoint) : true;

    const extractModel =
      getProviderEnvModel(meta.id, "extract") ||
      (isEnvActive ? process.env.MODEL_NAME?.trim() : undefined) ||
      meta.defaultExtractModel;
    const qaModel =
      getProviderEnvModel(meta.id, "qa") ||
      (isEnvActive
        ? process.env.QA_MODEL_NAME?.trim() || process.env.MODEL_NAME?.trim()
        : undefined) ||
      meta.defaultQaModel;

    return {
      ...meta,
      configured: hasKey && endpointConfigured,
      endpointConfigured,
      effectiveExtractModel: extractModel,
      effectiveQaModel: qaModel,
    };
  });

  return { activeProvider, providers };
}
