"use client";

import {
  ChevronDown,
  ChevronUp,
  FileImage,
  Loader2,
  Sparkles,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface SampleItem {
  name: string;
  split: "train" | "test";
}

interface BillUploaderProps {
  onFileSelected: (file: File) => void;
  onSelectSample: (fileName: string) => void;
  samples: SampleItem[];
  isLoading: boolean;
  activeFileName?: string | null;
  onValidationError?: (message: string) => void;
}

const ACCEPTED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function getProviderDot(name: string): string {
  const upper = name.toUpperCase();
  if (upper.startsWith("KESC") || upper.startsWith("KE")) return "bg-amber-500";
  if (upper.startsWith("LESCO")) return "bg-sky-500";
  if (upper.startsWith("IESCO")) return "bg-emerald-500";
  return "bg-slate-400";
}

export function BillUploader({
  onFileSelected,
  onSelectSample,
  samples,
  isLoading,
  activeFileName,
  onValidationError,
}: BillUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [splitFilter, setSplitFilter] = useState<"all" | "train" | "test">(
    "all"
  );
  const [samplesOpen, setSamplesOpen] = useState(true);

  const filteredSamples = useMemo(() => {
    if (splitFilter === "all") return samples;
    return samples.filter((s) => s.split === splitFilter);
  }, [samples, splitFilter]);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.type && !ACCEPTED_TYPES.has(file.type.toLowerCase())) {
      onValidationError?.(
        `Unsupported image format "${file.type}". Please upload a PNG, JPG, or WEBP bill image.`
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onValidationError?.(
        "Image exceeds the 15 MB limit. Please upload a smaller scan or photo."
      );
      return;
    }
    onFileSelected(file);
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={isLoading ? -1 : 0}
        aria-label="Upload electricity bill image"
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isLoading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!isLoading) handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !isLoading && inputRef.current?.click()}
        className={cn(
          "group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-6 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2",
          isDragging
            ? "border-teal-600 bg-teal-50/80 scale-[1.01]"
            : "border-slate-300/90 bg-white hover:border-teal-500 hover:bg-teal-50/20 shadow-xs",
          isLoading && "cursor-not-allowed opacity-75"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={isLoading}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <div
          className={cn(
            "mb-3 flex h-12 w-12 items-center justify-center rounded-2xl transition-colors",
            isDragging
              ? "bg-teal-600 text-white"
              : "bg-teal-50 text-teal-700 group-hover:bg-teal-100"
          )}
        >
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <p className="text-sm font-semibold text-slate-900">
          {isLoading
            ? "Analyzing bill image..."
            : "Drop a bill scan here, or click to browse"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports KE, LESCO &amp; IESCO (.png, .jpg, .webp) — handles tilted photos, Urdu notes &amp; redactions
        </p>
        {activeFileName && (
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900">
            <FileImage className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            {activeFileName}
          </span>
        )}
      </div>

      {samples.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setSamplesOpen((o) => !o)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              <span>Sample Bills ({samples.length})</span>
              {samplesOpen ? (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            {samplesOpen && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/60 p-0.5 text-[11px]">
                {(["all", "train", "test"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSplitFilter(tab)}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium capitalize transition-colors",
                      splitFilter === tab
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </div>

          {samplesOpen && (
            <div className="p-3 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {filteredSamples.map((s) => {
                const isSelected = activeFileName === s.name;
                return (
                  <button
                    key={s.name}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onSelectSample(s.name)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all disabled:opacity-50",
                      isSelected
                        ? "border-teal-700 bg-teal-700 text-white shadow-xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-teal-400 hover:bg-teal-50/60"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        isSelected ? "bg-white" : getProviderDot(s.name)
                      )}
                      aria-hidden="true"
                    />
                    <span>{s.name.replace(/\.(png|jpe?g|webp)$/i, "")}</span>
                    <span
                      className={cn(
                        "text-[10px]",
                        isSelected ? "text-teal-100" : "text-slate-400"
                      )}
                    >
                      {s.split}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
