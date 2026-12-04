"use client";

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  FileSpreadsheet,
  Loader2,
  Play,
  ShieldAlert,
} from "lucide-react";
import { useState } from "react";
import {
  type ProviderSelection,
  ProviderSelector,
} from "@/components/ProviderSelector";

interface BatchResponse {
  level1OutputPath: string;
  level2OutputPath: string;
  billsProcessed: number;
  questionsAnswered: number;
  cacheHits?: { extract: number; qa: number };
  logs: string[];
  errors: Array<{ billId: string; questionId?: string; error: string }>;
}

export default function BatchPage() {
  const [billsDir, setBillsDir] = useState("");
  const [outputDir, setOutputDir] = useState("");
  const [useCache, setUseCache] = useState(true);
  const [aiSelection, setAiSelection] = useState<ProviderSelection>({
    provider: "",
    modelName: "",
    qaModelName: "",
    apiKey: "",
    azureEndpoint: "",
  });
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<BatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRunBatch = async () => {
    setError(null);
    setResult(null);
    setIsRunning(true);

    try {
      const res = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billsDir: billsDir.trim() || undefined,
          outputDir: outputDir.trim() || undefined,
          useCache,
          provider: aiSelection.provider.trim() || undefined,
          modelName: aiSelection.modelName.trim() || undefined,
          qaModelName: aiSelection.qaModelName.trim() || undefined,
          apiKey: aiSelection.apiKey.trim() || undefined,
          azureEndpoint: aiSelection.azureEndpoint.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Batch generation failed.");
      }
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to run batch pipeline."
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Batch CSV Generator (Level 1 &amp; Level 2)
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Runs the shared extraction and Q&amp;A pipeline on the test bills folder to generate RFC-4180 UTF-8 files at{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
            output/level1.csv
          </code>{" "}
          and{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
            output/level2.csv
          </code>
          .
        </p>
      </div>

      {/* AI Provider Selector */}
      <ProviderSelector value={aiSelection} onChange={setAiSelection} />

      {/* Free-Tier Rate-Limit Protection Overview */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <Clock className="h-4 w-4 text-teal-600" aria-hidden="true" />
            Sequential Pacing
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            Runs 1 API call at a time with a 3s pause (<code className="text-slate-700">BATCH_DELAY_MS</code>) to stay under free-tier RPM caps.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <Database className="h-4 w-4 text-teal-600" aria-hidden="true" />
            Resumable Disk Cache
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            Stores verified results in <code className="text-slate-700">.cache/</code> so interrupted runs resume without burning daily quota.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <ShieldAlert className="h-4 w-4 text-teal-600" aria-hidden="true" />
            429 Exponential Backoff
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            Automatically waits <code className="text-slate-700">10s → 20s → 40s</code> if a rate-limit response occurs.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="bills-dir-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Bills Folder (optional override)
            </label>
            <input
              id="bills-dir-input"
              type="text"
              value={billsDir}
              onChange={(e) => setBillsDir(e.target.value)}
              placeholder="Default: ../data/test/bills"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="output-dir-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Output Folder (optional override)
            </label>
            <input
              id="output-dir-input"
              type="text"
              value={outputDir}
              onChange={(e) => setOutputDir(e.target.value)}
              placeholder="Default: ../output"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="space-y-1.5 text-xs text-slate-500">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={useCache}
                onChange={(e) => setUseCache(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Use local <code className="rounded bg-slate-100 px-1 py-0.5">.cache/</code> (resume safely without wasting free-tier quota)
            </label>
            <div>
              Equivalent CLI command:{" "}
              <code className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-800">
                npm run generate:csvs{!useCache ? " -- --no-cache" : ""}
              </code>
            </div>
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={handleRunBatch}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-50"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing 10 bills + 120 questions...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                Generate CSV Files
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">Batch Run Failed</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Batch Generation Complete
            </div>
            {result.cacheHits && (
              <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 border border-emerald-200">
                Cache hits: {result.cacheHits.extract} extract, {result.cacheHits.qa} Q&amp;A
              </span>
            )}
          </div>
          <div className="grid gap-3 text-xs text-emerald-900 sm:grid-cols-2">
            <div className="flex items-center gap-2.5 rounded-xl bg-white p-3 border border-emerald-200 shadow-xs">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <p className="font-semibold">Level 1 CSV</p>
                <p className="truncate text-slate-600">
                  {result.billsProcessed} rows → {result.level1OutputPath}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-white p-3 border border-emerald-200 shadow-xs">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <p className="font-semibold">Level 2 CSV</p>
                <p className="truncate text-slate-600">
                  {result.questionsAnswered} rows → {result.level2OutputPath}
                </p>
              </div>
            </div>
          </div>
          {result.logs?.length > 0 && (
            <pre className="max-h-64 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
              {result.logs.join("\n")}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
