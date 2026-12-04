"use client";

import { AlertCircle, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { BillChat } from "@/components/BillChat";
import { BillCompareView } from "@/components/BillCompareView";
import { BillImageViewer } from "@/components/BillImageViewer";
import { BillUploader } from "@/components/BillUploader";
import { ExtractedBillView } from "@/components/ExtractedBillView";
import {
  type ProviderSelection,
  ProviderSelector,
} from "@/components/ProviderSelector";
import type { ExtractedBill } from "@/lib/schemas";

interface SampleItem {
  name: string;
  split: "train" | "test";
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export default function HomePage() {
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [bill, setBill] = useState<ExtractedBill | null>(null);
  const [pinnedBill, setPinnedBill] = useState<{
    fileName: string;
    bill: ExtractedBill;
  } | null>(null);
  const [modelMeta, setModelMeta] = useState<{
    provider: string;
    modelName: string;
  } | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [aiSelection, setAiSelection] = useState<ProviderSelection>({
    provider: "",
    modelName: "",
    qaModelName: "",
    apiKey: "",
    azureEndpoint: "",
  });

  useEffect(() => {
    fetch("/api/sample-bills")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.samples)) {
          setSamples(data.samples);
        }
      })
      .catch(() => {});
  }, []);

  const decodeFile = async (file: File) => {
    setError(null);
    setBill(null);
    setActiveFileName(file.name);
    setMimeType(file.type || "image/png");
    setIsExtracting(true);

    try {
      const dataUrl = await fileToDataUrl(file);
      setImageDataUrl(dataUrl);

      const formData = new FormData();
      formData.append("file", file);
      if (aiSelection.provider.trim()) {
        formData.append("provider", aiSelection.provider.trim());
      }
      if (aiSelection.modelName.trim()) {
        formData.append("modelName", aiSelection.modelName.trim());
      }
      if (aiSelection.apiKey.trim()) {
        formData.append("apiKey", aiSelection.apiKey.trim());
      }
      if (aiSelection.azureEndpoint.trim()) {
        formData.append("azureEndpoint", aiSelection.azureEndpoint.trim());
      }

      const res = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Extraction failed.");
      }

      setBill(data.bill);
      setModelMeta({ provider: data.provider, modelName: data.modelName });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to decode bill image."
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSelectSample = async (fileName: string) => {
    setError(null);
    try {
      const res = await fetch(
        `/api/sample-bills?file=${encodeURIComponent(fileName)}`
      );
      if (!res.ok) {
        throw new Error(`Could not load sample "${fileName}".`);
      }
      const blob = await res.blob();
      const file = new File([blob], fileName, {
        type: blob.type || "image/png",
      });
      await decodeFile(file);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load sample bill."
      );
    }
  };

  const isCurrentPinned = Boolean(
    pinnedBill && activeFileName && pinnedBill.fileName === activeFileName
  );

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Interactive Bill Decoder
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            Select your AI provider, extract strict Level 1 fields, inspect 12-month history &amp; Urdu notes, and ask math-verified questions.
          </p>
        </div>

        {modelMeta && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 shadow-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Last run: {modelMeta.provider} / {modelMeta.modelName}
          </span>
        )}
      </div>

      {/* Multi-Provider Selector (OpenRouter, Gemini, Azure, OpenAI, Claude) */}
      <ProviderSelector value={aiSelection} onChange={setAiSelection} />

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/90 p-4 text-xs text-red-800 shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-red-900">Unable to process bill</p>
              <p className="mt-0.5 leading-relaxed">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="rounded-lg p-1 text-red-500 hover:bg-red-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Side-by-Side Bill Comparison Banner/Table when 2 bills are loaded */}
      {pinnedBill && bill && activeFileName && !isCurrentPinned && (
        <BillCompareView
          billA={pinnedBill}
          billB={{ fileName: activeFileName, bill }}
          onClearPin={() => setPinnedBill(null)}
        />
      )}

      {pinnedBill && (!bill || isCurrentPinned) && (
        <div className="flex items-center justify-between rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-900">
          <span>
            <strong>{pinnedBill.fileName}</strong> is pinned as Bill A. Select or upload a second bill to compare side-by-side.
          </span>
          <button
            type="button"
            onClick={() => setPinnedBill(null)}
            className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-teal-100"
          >
            Unpin
          </button>
        </div>
      )}

      {/* Split-Screen Main Workspace */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Sticky Column: Uploader + Image Viewer */}
        <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-5">
          <BillUploader
            onFileSelected={decodeFile}
            onSelectSample={handleSelectSample}
            samples={samples}
            isLoading={isExtracting}
            activeFileName={activeFileName}
            onValidationError={(msg) => setError(msg)}
          />
          <BillImageViewer
            imageUrl={imageDataUrl}
            fileName={activeFileName}
          />
        </div>

        {/* Right Column: Extracted Details + Level 2 Q&A */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          {isExtracting ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
                <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
                <div>
                  <p className="text-sm font-semibold text-teal-950">
                    Decoding {activeFileName}...
                  </p>
                  <p className="text-xs text-teal-800">
                    Reading billing dates, charges, taxes, Urdu notes, and 12-month history
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div className="h-2.5 w-20 rounded bg-slate-200" />
                    <div className="mt-3 h-6 w-24 rounded bg-slate-200" />
                    <div className="mt-2 h-2 w-16 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
              <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            </div>
          ) : bill ? (
            <ExtractedBillView
              bill={bill}
              fileName={activeFileName}
              isPinnedForCompare={isCurrentPinned}
              onPinForCompare={() => {
                if (activeFileName) {
                  setPinnedBill(
                    isCurrentPinned ? null : { fileName: activeFileName, bill }
                  );
                }
              }}
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/80 p-8 text-center shadow-xs">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                Ready to decode your electricity bill
              </p>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Drop a KE, LESCO, or IESCO bill scan on the left—or click any sample bill—to inspect Level 1 JSON, plain-language line item explanations, usage charts, and math-verified Q&amp;A.
              </p>
            </div>
          )}

          <BillChat
            key={activeFileName ?? "empty"}
            bill={bill}
            imageDataUrl={imageDataUrl}
            mimeType={mimeType}
            provider={aiSelection.provider}
            modelName={aiSelection.qaModelName || aiSelection.modelName}
            apiKey={aiSelection.apiKey}
            azureEndpoint={aiSelection.azureEndpoint}
          />
        </div>
      </div>
    </div>
  );
}
