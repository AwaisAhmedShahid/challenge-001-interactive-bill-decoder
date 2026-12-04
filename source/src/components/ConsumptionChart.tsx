"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ExtractedBill, UsageHistoryEntry } from "@/lib/schemas";
import { cn, formatPKR } from "@/lib/utils";

interface ConsumptionChartProps {
  bill: ExtractedBill;
}

export function ConsumptionChart({ bill }: ConsumptionChartProps) {
  const history = bill.extended.usage_history ?? [];
  const valid = history.filter(
    (h): h is UsageHistoryEntry & { units: number } =>
      h.units !== null && Number.isFinite(h.units)
  );
  const prevOnly = valid.filter((h) => !h.is_current_month);
  const avgUnits =
    prevOnly.length > 0
      ? Math.round(
          (prevOnly.reduce((acc, h) => acc + h.units, 0) / prevOnly.length) * 10
        ) / 10
      : null;

  const peakEntry =
    prevOnly.length > 0
      ? prevOnly.reduce((a, b) => (b.units > a.units ? b : a))
      : null;

  const keBilling = bill.extended.billing_payment_history ?? [];

  if (valid.length === 0 && keBilling.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
        No 12-month usage or billing history table was found on this bill image.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {valid.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Usage History ({valid.length} Months)
              </h3>
              <p className="text-xs text-slate-500">
                Monthly units (kWh) printed on the bill — negative bars represent net solar export credits
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
                Prior Months
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Export Credit
              </span>
            </div>
          </div>

          {/* Quick Stats Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Prior {prevOnly.length}M Average
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                {avgUnits !== null ? `${avgUnits} kWh` : "N/A"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Peak Prior Month
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                {peakEntry ? `${peakEntry.month} (${peakEntry.units})` : "N/A"}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Current vs Avg
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                {bill.level1.units_consumed !== null && avgUnits !== null
                  ? `${bill.level1.units_consumed - avgUnits >= 0 ? "+" : ""}${Math.round((bill.level1.units_consumed - avgUnits) * 10) / 10} kWh`
                  : "N/A"}
              </p>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={valid}
                margin={{ top: 10, right: 10, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={44}
                />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                <ReferenceLine y={0} stroke="#94a3b8" />
                {avgUnits !== null && (
                  <ReferenceLine
                    y={avgUnits}
                    stroke="#0f766e"
                    strokeDasharray="4 4"
                    label={{
                      value: `Avg ${avgUnits}`,
                      position: "insideTopRight",
                      fill: "#0f766e",
                      fontSize: 10,
                    }}
                  />
                )}
                <Tooltip
                  formatter={(value) => [`${value ?? 0} kWh`, "Units"]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    boxShadow: "0 10px 15px -3px rgba(15, 23, 42, 0.08)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="units" radius={[5, 5, 0, 0]}>
                  {valid.map((entry, idx) => {
                    let fill = "#0d9488";
                    if (entry.is_current_month) fill = "#f59e0b";
                    else if (entry.units < 0) fill = "#10b981";
                    return <Cell key={`${entry.month}-${idx}`} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Detailed Monthly History Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Month</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Units</th>
                  <th className="px-3 py-2 text-right font-medium">Billed</th>
                  <th className="px-3 py-2 text-right font-medium">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((row, idx) => (
                  <tr
                    key={`${row.month}-${idx}`}
                    className={cn(
                      "hover:bg-slate-50/70",
                      row.is_current_month && "bg-amber-50/40 font-medium"
                    )}
                  >
                    <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                      {row.month}
                      {row.is_current_month && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Current
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-slate-500">
                      {row.status ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                      {row.units !== null ? `${row.units}` : "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                      {row.bill_amount !== null ? formatPKR(row.bill_amount) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.payment_amount !== null ? (
                        <span
                          className={cn(
                            "font-medium",
                            row.payment_amount === 0
                              ? "text-red-600"
                              : "text-emerald-700"
                          )}
                        >
                          {formatPKR(row.payment_amount)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KE 3-Month Billing & Payment History */}
      {keBilling.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-4 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Billing &amp; Payment History (Last {keBilling.length} Months)
            </span>
            <span className="text-[11px] text-slate-500">
              Printed on K-Electric bill
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-[11px] text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Month</th>
                <th className="px-3 py-2 text-right font-medium">Billed Amount</th>
                <th className="px-3 py-2 font-medium">Pay Date</th>
                <th className="px-4 py-2 text-right font-medium">Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {keBilling.map((row, idx) => (
                <tr key={`${row.month_label}-${idx}`} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2 font-medium text-slate-800">
                    {row.month_label}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                    {formatPKR(row.billed_amount)}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-slate-600">
                    {row.pay_date ?? "—"}
                  </td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums text-emerald-700">
                    {formatPKR(row.payment_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
