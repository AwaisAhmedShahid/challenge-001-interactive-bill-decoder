"use client";

import { ArrowRight, GitCompare, X } from "lucide-react";
import type { ExtractedBill } from "@/lib/schemas";
import { cn, formatPKR } from "@/lib/utils";

interface PinnedBill {
  fileName: string;
  bill: ExtractedBill;
}

interface BillCompareViewProps {
  billA: PinnedBill;
  billB: PinnedBill;
  onClearPin: () => void;
}

function formatDelta(a: number | null, b: number | null, unit: "pkr" | "kwh") {
  if (a === null || b === null) return "—";
  const diff = Math.round((b - a) * 100) / 100;
  const sign = diff > 0 ? "+" : "";
  if (unit === "kwh") return `${sign}${diff} kWh`;
  return `${sign}${formatPKR(diff)}`;
}

export function BillCompareView({
  billA,
  billB,
  onClearPin,
}: BillCompareViewProps) {
  const a = billA.bill.level1;
  const b = billB.bill.level1;

  const rows = [
    {
      label: "Provider & Tariff",
      valA: `${a.provider ?? "—"} (${a.tariff ?? "—"})`,
      valB: `${b.provider ?? "—"} (${b.tariff ?? "—"})`,
      delta: "—",
      diffNum: 0,
    },
    {
      label: "Bill Month",
      valA: a.bill_month ?? "—",
      valB: b.bill_month ?? "—",
      delta: "—",
      diffNum: 0,
    },
    {
      label: "Units Consumed",
      valA: a.units_consumed !== null ? `${a.units_consumed} kWh` : "—",
      valB: b.units_consumed !== null ? `${b.units_consumed} kWh` : "—",
      delta: formatDelta(a.units_consumed, b.units_consumed, "kwh"),
      diffNum:
        a.units_consumed !== null && b.units_consumed !== null
          ? b.units_consumed - a.units_consumed
          : 0,
    },
    {
      label: "Total Charges",
      valA: formatPKR(a.total_charges),
      valB: formatPKR(b.total_charges),
      delta: formatDelta(a.total_charges, b.total_charges, "pkr"),
      diffNum:
        a.total_charges !== null && b.total_charges !== null
          ? b.total_charges - a.total_charges
          : 0,
    },
    {
      label: "Total Taxes",
      valA: formatPKR(a.total_taxes),
      valB: formatPKR(b.total_taxes),
      delta: formatDelta(a.total_taxes, b.total_taxes, "pkr"),
      diffNum:
        a.total_taxes !== null && b.total_taxes !== null
          ? b.total_taxes - a.total_taxes
          : 0,
    },
    {
      label: "Current Bill",
      valA: formatPKR(a.current_bill),
      valB: formatPKR(b.current_bill),
      delta: formatDelta(a.current_bill, b.current_bill, "pkr"),
      diffNum:
        a.current_bill !== null && b.current_bill !== null
          ? b.current_bill - a.current_bill
          : 0,
    },
    {
      label: "Payable Within Due Date",
      valA: formatPKR(a.payable_within_due_date),
      valB: formatPKR(b.payable_within_due_date),
      delta: formatDelta(
        a.payable_within_due_date,
        b.payable_within_due_date,
        "pkr"
      ),
      diffNum:
        a.payable_within_due_date !== null && b.payable_within_due_date !== null
          ? b.payable_within_due_date - a.payable_within_due_date
          : 0,
    },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-teal-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 bg-teal-50/70 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-950">
          <GitCompare className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>Side-by-Side Comparison:</span>
          <span className="rounded bg-white px-2 py-0.5 border border-teal-200">
            {billA.fileName}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          <span className="rounded bg-white px-2 py-0.5 border border-teal-200">
            {billB.fileName}
          </span>
        </div>
        <button
          type="button"
          onClick={onClearPin}
          aria-label="Clear bill comparison"
          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
        >
          <X className="h-3 w-3" />
          Clear
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">Metric</th>
              <th className="px-4 py-2 text-right font-medium">
                Bill A ({billA.fileName.replace(/\.[^.]+$/, "")})
              </th>
              <th className="px-4 py-2 text-right font-medium">
                Bill B ({billB.fileName.replace(/\.[^.]+$/, "")})
              </th>
              <th className="px-4 py-2 text-right font-medium">Difference (B − A)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.label} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5 font-medium text-slate-800">
                  {r.label}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                  {r.valA}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                  {r.valB}
                </td>
                <td
                  className={cn(
                    "px-4 py-2.5 text-right font-semibold tabular-nums",
                    r.diffNum > 0
                      ? "text-amber-700"
                      : r.diffNum < 0
                        ? "text-emerald-700"
                        : "text-slate-400"
                  )}
                >
                  {r.delta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
