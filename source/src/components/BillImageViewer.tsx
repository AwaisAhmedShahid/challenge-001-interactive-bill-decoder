"use client";

import {
  Expand,
  FileSearch,
  RefreshCw,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useState } from "react";

interface BillImageViewerProps {
  imageUrl: string | null;
  fileName?: string | null;
}

export function BillImageViewer({ imageUrl, fileName }: BillImageViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  // Reset zoom/rotation when loading a new bill
  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [imageUrl]);

  // Close lightbox with Escape key
  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen]);

  if (!imageUrl) {
    return (
      <div className="flex h-[380px] items-center justify-center rounded-2xl border border-slate-200/90 bg-white/70 p-6 text-center shadow-xs">
        <div className="max-w-xs space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <FileSearch className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Document Preview
          </p>
          <p className="text-xs leading-relaxed text-slate-500">
            Select a sample bill or drop your own image above to inspect it side-by-side with zoom and 90° rotation controls.
          </p>
        </div>
      </div>
    );
  }

  const controls = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 transition-colors"
      >
        <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span className="min-w-[46px] text-center text-xs font-semibold tabular-nums text-slate-700">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 transition-colors"
      >
        <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <div className="mx-1 h-4 w-px bg-slate-200" />
      <button
        type="button"
        aria-label="Rotate 90 degrees left"
        title="Rotate 90° left"
        onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 transition-colors"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Rotate 90 degrees right"
        title="Rotate 90° right"
        onClick={() => setRotation((r) => (r + 90) % 360)}
        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 transition-colors"
      >
        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Reset zoom and rotation"
        title="Reset view"
        onClick={() => {
          setZoom(1);
          setRotation(0);
        }}
        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 transition-colors"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {!fullscreen && (
        <button
          type="button"
          aria-label="Open fullscreen preview"
          title="Fullscreen"
          onClick={() => setFullscreen(true)}
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <Expand className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  return (
    <>
      <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate text-xs font-semibold text-slate-800">
              {fileName || "Uploaded Bill"}
            </span>
            {rotation !== 0 && (
              <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600">
                {rotation}°
              </span>
            )}
          </div>
          {controls}
        </div>

        <div className="relative h-[520px] overflow-auto bg-slate-100/70 p-4 flex items-start justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={fileName || "Electricity bill preview"}
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: "center center",
              transition: "transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1)",
            }}
            className="max-w-full rounded-lg shadow-md object-contain"
          />
        </div>
      </div>

      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen bill image preview"
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 py-3 text-white">
            <span className="truncate text-sm font-semibold">
              {fileName || "Bill Preview"}
            </span>
            <div className="flex items-center gap-2">
              <div className="text-slate-900">{controls}</div>
              <button
                type="button"
                aria-label="Close fullscreen preview"
                onClick={() => setFullscreen(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div
            className="flex-1 overflow-auto p-6 flex items-center justify-center"
            onClick={(e) => {
              if (e.target === e.currentTarget) setFullscreen(false);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={fileName || "Fullscreen electricity bill preview"}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: "center center",
                transition: "transform 150ms ease",
              }}
              className="max-h-[86vh] max-w-full rounded-lg shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
