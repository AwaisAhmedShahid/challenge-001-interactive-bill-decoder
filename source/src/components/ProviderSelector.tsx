"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  KeyRound,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface ProviderStatus {
  id: "openrouter" | "google" | "azure" | "openai" | "anthropic";
  label: string;
  shortLabel: string;
  envKeyName: string;
  defaultExtractModel: string;
  defaultQaModel: string;
  suggestedModels: string[];
  requiresEndpoint?: boolean;
  configured: boolean;
  endpointConfigured: boolean;
  effectiveExtractModel: string;
  effectiveQaModel: string;
}

export interface ProviderSelection {
  provider: string;
  modelName: string;
  qaModelName: string;
  apiKey: string;
  azureEndpoint: string;
}

interface ProviderSelectorProps {
  value: ProviderSelection;
  onChange: (next: ProviderSelection) => void;
  showQaModel?: boolean;
}

export function ProviderSelector({
  value,
  onChange,
  showQaModel = true,
}: ProviderSelectorProps) {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [envActiveProvider, setEnvActiveProvider] = useState<string>("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    fetch("/api/providers")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.providers)) {
          setProviders(data.providers);
          setEnvActiveProvider(data.activeProvider ?? "");
          if (!value.provider && data.activeProvider) {
            onChange({
              ...value,
              provider: data.activeProvider,
            });
          }
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentId = value.provider || envActiveProvider || "google";
  const currentMeta = providers.find((p) => p.id === currentId);

  const handleSelectProvider = (id: ProviderStatus["id"]) => {
    const meta = providers.find((p) => p.id === id);
    onChange({
      ...value,
      provider: id,
      modelName: "",
      qaModelName: "",
    });
    if (meta && !meta.configured && !value.apiKey) {
      setExpanded(true);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-800">
            AI Provider
          </span>
          {currentMeta && (
            <span className="hidden text-[11px] text-slate-500 sm:inline">
              • Active:{" "}
              <span className="font-mono font-medium text-slate-700">
                {value.modelName.trim() || currentMeta.effectiveExtractModel}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((s) => !s)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
        >
          <SlidersHorizontal className="h-3 w-3 text-teal-600" aria-hidden="true" />
          Model &amp; Key
          {expanded ? (
            <ChevronUp className="h-3 w-3 text-slate-400" />
          ) : (
            <ChevronDown className="h-3 w-3 text-slate-400" />
          )}
        </button>
      </div>

      {/* 5 Provider Selector Pills */}
      <div
        role="radiogroup"
        aria-label="Select AI provider"
        className="flex flex-wrap gap-1.5"
      >
        {(providers.length > 0
          ? providers
          : [
              { id: "openrouter", shortLabel: "OpenRouter", configured: false },
              { id: "google", shortLabel: "Gemini", configured: false },
              { id: "azure", shortLabel: "Azure", configured: false },
              { id: "openai", shortLabel: "OpenAI", configured: false },
              { id: "anthropic", shortLabel: "Claude", configured: false },
            ]
        ).map((p) => {
          const isSelected = currentId === p.id;
          const isReady = p.configured || (isSelected && Boolean(value.apiKey.trim()));
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSelectProvider(p.id as ProviderStatus["id"])}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                isSelected
                  ? "border-teal-700 bg-teal-700 text-white shadow-xs"
                  : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-teal-400 hover:bg-teal-50/50"
              )}
            >
              <span
                title={
                  isReady
                    ? "API key configured"
                    : "API key not yet set in .env"
                }
                className={cn(
                  "h-2 w-2 rounded-full",
                  isReady
                    ? isSelected
                      ? "bg-emerald-300"
                      : "bg-emerald-500"
                    : isSelected
                      ? "bg-amber-300"
                      : "bg-slate-300"
                )}
              />
              <span>{p.shortLabel}</span>
              {p.id === envActiveProvider && (
                <span
                  className={cn(
                    "text-[9px] uppercase tracking-wider px-1 py-0.5 rounded",
                    isSelected
                      ? "bg-teal-800 text-teal-100"
                      : "bg-slate-200/80 text-slate-600"
                  )}
                >
                  .env
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Expandable Model / Endpoint / Key Overrides */}
      {expanded && currentMeta && (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          {/* Status line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              {currentMeta.configured ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>
                    <strong className="text-slate-800">{currentMeta.label}</strong> is ready in{" "}
                    <code className="rounded bg-slate-100 px-1 py-0.5">{currentMeta.envKeyName}</code>
                  </span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                  <span>
                    Add{" "}
                    <code className="rounded bg-amber-50 px-1 py-0.5 font-semibold text-amber-900">
                      {currentMeta.envKeyName}
                    </code>{" "}
                    to <code className="rounded bg-slate-100 px-1 py-0.5">source/.env</code> or paste a session key below.
                  </span>
                </>
              )}
            </span>
          </div>

          {/* Preset model chips */}
          {currentMeta.suggestedModels.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 mr-1">
                Presets:
              </span>
              {currentMeta.suggestedModels.map((m) => {
                const active =
                  (value.modelName.trim() || currentMeta.effectiveExtractModel) ===
                  m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        modelName: m,
                      })
                    }
                    className={cn(
                      "rounded-lg border px-2 py-0.5 font-mono text-[11px] transition-colors",
                      active
                        ? "border-teal-600 bg-teal-50 font-semibold text-teal-900"
                        : "border-slate-200 bg-white text-slate-600 hover:border-teal-400"
                    )}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          )}

          <div
            className={cn(
              "grid gap-3",
              currentMeta.requiresEndpoint ? "sm:grid-cols-2 lg:grid-cols-4" : showQaModel ? "sm:grid-cols-3" : "sm:grid-cols-2"
            )}
          >
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                {currentMeta.id === "azure"
                  ? "Azure Deployment (Extract)"
                  : "Extraction Model"}
              </label>
              <input
                type="text"
                value={value.modelName}
                onChange={(e) =>
                  onChange({ ...value, modelName: e.target.value })
                }
                placeholder={currentMeta.effectiveExtractModel}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>

            {showQaModel && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  {currentMeta.id === "azure"
                    ? "Azure Deployment (Q&A)"
                    : "Q&A Model"}
                </label>
                <input
                  type="text"
                  value={value.qaModelName}
                  onChange={(e) =>
                    onChange({ ...value, qaModelName: e.target.value })
                  }
                  placeholder={currentMeta.effectiveQaModel}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>
            )}

            {currentMeta.requiresEndpoint && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Azure Resource / Endpoint
                </label>
                <input
                  type="text"
                  value={value.azureEndpoint}
                  onChange={(e) =>
                    onChange({ ...value, azureEndpoint: e.target.value })
                  }
                  placeholder={
                    currentMeta.endpointConfigured
                      ? "Configured in .env"
                      : "my-resource or https://..."
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Session API Key (optional)
              </label>
              <input
                type="password"
                value={value.apiKey}
                onChange={(e) => onChange({ ...value, apiKey: e.target.value })}
                placeholder={
                  currentMeta.configured
                    ? `Using ${currentMeta.envKeyName} from .env`
                    : `Paste ${currentMeta.shortLabel} key...`
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
