"use client";

import { HelpCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const EXPLANATIONS: Record<string, string> = {
  energy:
    "Base cost of electricity units (kWh) consumed across tariff slabs or Peak/Off-Peak rates.",
  fixed:
    "Monthly fixed connection charge set by NEPRA based on your sanctioned load or tariff category.",
  fpa:
    "Fuel Price Adjustment (FPA/FCA): difference between reference fuel cost and actual generation fuel cost from a prior month.",
  quarterly_adjustment:
    "Uniform Quarterly Tariff Adjustment (QTA) approved by NEPRA to recover quarterly capacity and distribution variations.",
  surcharge:
    "Financing / PHL / F.C. Surcharge levied per unit to service power-sector debt obligations.",
  meter_rent:
    "Monthly meter maintenance or service rent charged by the utility.",
  subsidy:
    "Government of Pakistan tariff relief credit subtracted from your gross electricity charges.",
  other:
    "Miscellaneous utility charge line printed in the charges section.",
  gst:
    "General Sales Tax levied on electricity charges and fuel adjustments.",
  electricity_duty:
    "Provincial Electricity Duty (ED) calculated as a percentage of variable energy charges.",
  income_tax:
    "Advance / withholding Income Tax applied when the bill exceeds statutory thresholds or for non-filers.",
  municipal_tax:
    "Municipal / local utility tax such as KMC MUCT collected on behalf of local authorities.",
  other_tax:
    "Additional government levies such as PTV Fee, Extra Tax, or Further Tax.",
};

export function LineItemExplainer({ typeKey }: { typeKey: string }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const explanation = EXPLANATIONS[typeKey];

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  if (!explanation) return null;

  return (
    <span ref={wrapperRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Explain ${typeKey.replace(/_/g, " ")}`}
        className="ml-1.5 inline-flex items-center justify-center rounded-full p-0.5 text-slate-400 hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs leading-relaxed text-slate-100 shadow-xl"
        >
          <span className="block font-semibold text-teal-300 mb-0.5 uppercase tracking-wide text-[10px]">
            {typeKey.replace(/_/g, " ")}
          </span>
          {explanation}
        </span>
      )}
    </span>
  );
}
