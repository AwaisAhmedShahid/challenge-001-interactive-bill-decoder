"use client";

import { FileSpreadsheet, ShieldCheck, Sparkles, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-sm transition-transform group-hover:scale-[1.03]">
            <Zap className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                Utility Bill Decoder
              </span>
              <span className="hidden rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800 sm:inline-flex">
                KE • LESCO • IESCO
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-500 md:block">
              Structured Level 1 Extraction &amp; Math-Verified Customer Q&amp;A
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-medium text-emerald-800 lg:inline-flex"
            title="Personal identifiers are excluded automatically"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            PII-Safe Pipeline
          </span>

          <nav
            aria-label="Primary navigation"
            className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1 text-xs font-medium"
          >
            <Link
              href="/"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all",
                pathname === "/"
                  ? "bg-white text-slate-900 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              Decoder
            </Link>
            <Link
              href="/batch"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all",
                pathname === "/batch"
                  ? "bg-white text-slate-900 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              Batch CSV
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
