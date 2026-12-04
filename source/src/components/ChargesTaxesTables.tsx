"use client";

import { useState } from "react";
import type { ExtractedBill } from "@/lib/schemas";
import { cn, formatPKR } from "@/lib/utils";
import { LineItemExplainer } from "./LineItemExplainer";

interface ChargesTaxesTablesProps {
  bill: ExtractedBill;
}

const TYPE_LABELS: Record<string, string> = {
  energy: "Energy Charges",
  fixed: "Fixed Charges",
  fpa: "Fuel Price Adjustment (FPA/FCA)",
  quarterly_adjustment: "Quarterly Adjustment (QTA)",
  surcharge: "Surcharge (PHL / FC)",
  meter_rent: "Meter / Service Rent",
  subsidy: "Government Subsidy",
  other: "Other Charge",
  gst: "Sales Tax (GST)",
  electricity_duty: "Electricity Duty",
  income_tax: "Income Tax",
  municipal_tax: "Municipal Tax (MUCT)",
  other_tax: "Other Tax / TV Fee",
};

export function ChargesTaxesTables({ bill }: ChargesTaxesTablesProps) {
  const [explainerLang, setExplainerLang] = useState<"en" | "ur">("en");
  const { level1, extended } = bill;

  const detailedCharges =
    extended.charge_lines_detailed?.length > 0
      ? extended.charge_lines_detailed
      : level1.charges.map((c) => ({
          label: TYPE_LABELS[c.type] ?? c.type,
          type: c.type,
          units: null,
          rate: null,
          amount: c.amount,
        }));

  const detailedTaxes =
    extended.tax_lines_detailed?.length > 0
      ? extended.tax_lines_detailed
      : level1.taxes.map((t) => ({
          label: TYPE_LABELS[t.type] ?? t.type,
          type: t.type,
          amount: t.amount,
        }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Itemized Charges &amp; Taxes
          </h3>
          <p className="text-[11px] text-slate-500">
            Click any <span className="font-medium text-slate-700">?</span> icon for plain-language explanations
          </p>
        </div>
        <div
          role="group"
          aria-label="Explainer language"
          className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-0.5 text-xs shadow-xs"
        >
          <span className="px-2 text-[11px] text-slate-500">Explain in:</span>
          <button
            type="button"
            onClick={() => setExplainerLang("en")}
            className={cn(
              "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors",
              explainerLang === "en"
                ? "bg-teal-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setExplainerLang("ur")}
            className={cn(
              "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors",
              explainerLang === "ur"
                ? "bg-teal-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            اردو
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Charges Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-4 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Electricity Charges
            </span>
            <span className="text-xs font-bold tabular-nums text-slate-900">
              {formatPKR(level1.total_charges)}
            </span>
          </div>
          {detailedCharges.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              No itemized charges printed on this bill.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[11px] text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Line Item</th>
                  <th className="px-2 py-2 font-medium">Category</th>
                  <th className="px-4 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailedCharges.map((item, idx) => (
                  <tr
                    key={`${item.type}-${idx}`}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-slate-800">
                      <span className="font-medium">{item.label}</span>
                      <LineItemExplainer
                        typeKey={item.type}
                        language={explainerLang}
                      />
                      {(item.units !== null || item.rate !== null) && (
                        <div className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                          {item.units !== null ? `${item.units} units` : ""}
                          {item.units !== null && item.rate !== null ? " × " : ""}
                          {item.rate !== null ? `${item.rate}` : ""}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.type}
                      </span>
                    </td>
                    <td
                      className={cn(
                        "px-4 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap",
                        item.amount < 0 ? "text-emerald-700" : "text-slate-900"
                      )}
                    >
                      {formatPKR(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Taxes Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-4 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Taxes &amp; Government Duties
            </span>
            <span className="text-xs font-bold tabular-nums text-slate-900">
              {formatPKR(level1.total_taxes)}
            </span>
          </div>
          {detailedTaxes.length === 0 ? (
            <div className="p-4 text-xs text-slate-600 space-y-2">
              <p className="leading-relaxed">
                This utility prints a single combined tax figure without individual tax sub-lines.
              </p>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-700">Combined Taxes</span>
                <span className="font-bold tabular-nums text-slate-900">
                  {formatPKR(level1.total_taxes)}
                </span>
              </div>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[11px] text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Tax Line</th>
                  <th className="px-2 py-2 font-medium">Category</th>
                  <th className="px-4 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailedTaxes.map((item, idx) => (
                  <tr
                    key={`${item.type}-${idx}`}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      {item.label}
                      <LineItemExplainer
                        typeKey={item.type}
                        language={explainerLang}
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900">
                      {formatPKR(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
