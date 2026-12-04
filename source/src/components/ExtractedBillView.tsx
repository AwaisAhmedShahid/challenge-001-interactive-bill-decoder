"use client";

import {
  BarChart3,
  Calendar,
  Check,
  Code2,
  Copy,
  Download,
  Flame,
  Gauge,
  GitCompare,
  Languages,
  Layers,
  Sun,
  Zap,
} from "lucide-react";
import { useState } from "react";
import type { ExtractedBill } from "@/lib/schemas";
import { cn, formatPKR } from "@/lib/utils";
import { ChargesTaxesTables } from "./ChargesTaxesTables";
import { ConsumptionChart } from "./ConsumptionChart";

interface ExtractedBillViewProps {
  bill: ExtractedBill;
  fileName?: string | null;
  onPinForCompare?: () => void;
  isPinnedForCompare?: boolean;
}

function getProviderBadgeStyle(provider: string | null): string {
  if (provider === "KE") return "bg-amber-600 text-white";
  if (provider === "LESCO") return "bg-sky-700 text-white";
  if (provider === "IESCO") return "bg-emerald-700 text-white";
  return "bg-slate-700 text-white";
}

export function ExtractedBillView({
  bill,
  fileName,
  onPinForCompare,
  isPinnedForCompare,
}: ExtractedBillViewProps) {
  const { level1, extended } = bill;
  const [activeTab, setActiveTab] = useState<"breakdown" | "history" | "json">(
    "breakdown"
  );
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(level1, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(level1, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = (fileName ?? level1.provider ?? "bill").replace(
      /\.[^.]+$/,
      ""
    );
    a.download = `${base}-level1.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Compute Energy vs Tax percentage bar
  const energyPct =
    extended.energy_vs_tax_split?.energy_percent ??
    (level1.current_bill &&
    level1.current_bill > 0 &&
    level1.total_charges !== null
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((level1.total_charges / level1.current_bill) * 1000) / 10
          )
        )
      : null);
  const taxPct =
    extended.energy_vs_tax_split?.tax_percent ??
    (energyPct !== null ? Math.round((100 - energyPct) * 10) / 10 : null);

  return (
    <div className="space-y-4">
      {/* Top Status Badges + Compare Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-xs",
              getProviderBadgeStyle(level1.provider)
            )}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            {level1.provider ?? "Unknown Provider"}
          </span>
          {level1.tariff && (
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-xs">
              Tariff: <span className="font-semibold text-slate-900">{level1.tariff}</span>
            </span>
          )}
          {level1.sanctioned_load_kw !== null && (
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium tabular-nums text-slate-700 shadow-xs">
              Load: <span className="font-semibold text-slate-900">{level1.sanctioned_load_kw} kW</span>
            </span>
          )}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
              extended.connection_type === "net_metering"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-700"
            )}
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            {extended.connection_type === "net_metering"
              ? "Net-Metered (Solar)"
              : extended.connection_type === "standard"
                ? "Standard Connection"
                : "Connection Unknown"}
          </span>
        </div>

        {onPinForCompare && (
          <button
            type="button"
            onClick={onPinForCompare}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
              isPinnedForCompare
                ? "border-teal-600 bg-teal-50 text-teal-800"
                : "border-slate-200 bg-white text-slate-700 hover:border-teal-400 hover:bg-teal-50/40"
            )}
          >
            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
            {isPinnedForCompare ? "Pinned as Bill A" : "Pin to Compare"}
          </button>
        )}
      </div>

      {/* Primary KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-teal-200/90 bg-gradient-to-br from-teal-50 to-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
            Payable Within Due Date
          </p>
          <p className="mt-1.5 text-xl font-bold tracking-tight tabular-nums text-teal-950">
            {formatPKR(level1.payable_within_due_date)}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-teal-700">
            Due date: {level1.due_date ?? "N/A"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Payable After Due Date
          </p>
          <p className="mt-1.5 text-xl font-bold tracking-tight tabular-nums text-slate-900">
            {extended.not_to_be_paid
              ? "Not to be paid"
              : formatPKR(level1.payable_after_due_date)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {extended.late_payment_surcharges?.length > 0
              ? `${extended.late_payment_surcharges.length} surcharge slab(s)`
              : "Highest late amount"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Current Month Bill
          </p>
          <p className="mt-1.5 text-xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatPKR(level1.current_bill)}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-slate-500">
            Arrears: {formatPKR(level1.arrears)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Units Consumed
          </p>
          <p className="mt-1.5 text-xl font-bold tracking-tight tabular-nums text-slate-900">
            {level1.units_consumed !== null
              ? `${level1.units_consumed.toLocaleString()} kWh`
              : "See ToU rows"}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-slate-500">
            Month: {level1.bill_month ?? "N/A"}
          </p>
        </div>
      </div>

      {/* Energy vs Taxes Composition Bar */}
      {energyPct !== null && taxPct !== null && (
        <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-xs">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Current Bill Split: Charges vs Taxes
            </span>
            <span className="tabular-nums text-slate-600">
              <span className="font-semibold text-teal-700">{energyPct}%</span> Charges •{" "}
              <span className="font-semibold text-amber-700">{taxPct}%</span> Taxes
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              style={{ width: `${energyPct}%` }}
              className="bg-teal-600 transition-all duration-300"
            />
            <div
              style={{ width: `${taxPct}%` }}
              className="bg-amber-500 transition-all duration-300"
            />
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Extracted bill sections"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "breakdown"}
          onClick={() => setActiveTab("breakdown")}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all",
            activeTab === "breakdown"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          <Layers className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          Breakdown &amp; Tables
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "history"}
          onClick={() => setActiveTab("history")}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all",
            activeTab === "history"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          <BarChart3 className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          History &amp; Chart
          {extended.usage_history?.length > 0 && (
            <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
              {extended.usage_history.length}M
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "json"}
          onClick={() => setActiveTab("json")}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all",
            activeTab === "json"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          <Code2 className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          Level 1 JSON
        </button>
      </div>

      {/* Tab Panel 1: Breakdown */}
      {activeTab === "breakdown" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Billing Dates
              </div>
              <dl className="grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-slate-500">Bill Month</dt>
                <dd className="text-right font-semibold tabular-nums text-slate-900">
                  {level1.bill_month ?? "N/A"}
                </dd>
                <dt className="text-slate-500">Reading Date</dt>
                <dd className="text-right font-semibold tabular-nums text-slate-900">
                  {level1.reading_date ?? "N/A"}
                </dd>
                <dt className="text-slate-500">Issue Date</dt>
                <dd className="text-right font-semibold tabular-nums text-slate-900">
                  {level1.issue_date ?? "N/A"}
                </dd>
                <dt className="text-slate-500">Due Date</dt>
                <dd className="text-right font-semibold tabular-nums text-slate-900">
                  {level1.due_date ?? "N/A"}
                </dd>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Gauge className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Meter Readings
              </div>
              {extended.meter_readings_breakdown?.length > 1 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 text-[11px] text-slate-500">
                      <tr>
                        <th className="py-1 font-medium">Register</th>
                        <th className="py-1 text-right font-medium">Prev</th>
                        <th className="py-1 text-right font-medium">Curr</th>
                        <th className="py-1 text-right font-medium">Units</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {extended.meter_readings_breakdown.map((row, idx) => (
                        <tr key={`${row.label}-${idx}`}>
                          <td className="py-1.5 font-medium text-slate-700">
                            {row.label}
                          </td>
                          <td className="py-1.5 text-right tabular-nums text-slate-600">
                            {row.previous ?? "—"}
                          </td>
                          <td className="py-1.5 text-right tabular-nums text-slate-600">
                            {row.current ?? "—"}
                          </td>
                          <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">
                            {row.units ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <dl className="grid grid-cols-2 gap-y-2 text-xs">
                  <dt className="text-slate-500">Previous Reading</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900">
                    {level1.previous_reading ?? "N/A"}
                  </dd>
                  <dt className="text-slate-500">Current Reading</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900">
                    {level1.current_reading ?? "N/A"}
                  </dd>
                  <dt className="text-slate-500">Units Consumed</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900">
                    {level1.units_consumed ?? "N/A"}
                  </dd>
                </dl>
              )}
            </div>
          </div>

          {(extended.fpa_details?.amount !== null ||
            extended.urdu_notes_translated?.length > 0) && (
            <div className="grid gap-3 md:grid-cols-2">
              {extended.fpa_details?.amount !== null && (
                <div className="rounded-2xl border border-amber-200/90 bg-amber-50/70 p-4 text-xs shadow-xs">
                  <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-amber-900">
                    <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                    Fuel Price Adjustment (FPA / FCA)
                  </div>
                  <p className="text-amber-950">
                    <span className="font-bold tabular-nums">
                      {formatPKR(extended.fpa_details.amount)}
                    </span>
                    {extended.fpa_details.month_label
                      ? ` for ${extended.fpa_details.month_label}`
                      : ""}
                    {extended.fpa_details.units !== null
                      ? ` (${extended.fpa_details.units} units)`
                      : ""}
                  </p>
                  {extended.fpa_details.source_note && (
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                      {extended.fpa_details.source_note}
                    </p>
                  )}
                </div>
              )}

              {extended.urdu_notes_translated?.length > 0 && (
                <div className="rounded-2xl border border-slate-200/90 bg-white p-4 text-xs shadow-xs">
                  <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-800">
                    <Languages className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                    Translated Urdu Notes
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                    {extended.urdu_notes_translated.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <ChargesTaxesTables bill={bill} />
        </div>
      )}

      {/* Tab Panel 2: Usage History & Chart */}
      {activeTab === "history" && <ConsumptionChart bill={bill} />}

      {/* Tab Panel 3: Strict Level 1 JSON */}
      {activeTab === "json" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="text-xs font-semibold text-slate-700">
              Strict 18-Key Level 1 JSON (matches <code className="text-teal-800">level1.csv</code> schema)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          </div>
          <pre className="max-h-[480px] overflow-auto bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
            {JSON.stringify(level1, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
