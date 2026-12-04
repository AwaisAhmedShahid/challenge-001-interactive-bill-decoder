"use client";

import { HelpCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ExplainerMeta {
  en: string;
  ur: string;
}

const EXPLANATIONS: Record<string, ExplainerMeta> = {
  energy: {
    en: "Base cost of electricity units (kWh) consumed across tariff slabs or Peak/Off-Peak rates.",
    ur: "استعمال شدہ بجلی کے یونٹس کی بنیادی قیمت۔",
  },
  fixed: {
    en: "Monthly fixed connection charge set by NEPRA based on your sanctioned load or tariff category.",
    ur: "ماہانہ مقررہ چارجز جو کنکشن اور منظور شدہ لوڈ کے مطابق لاگو ہوتے ہیں۔",
  },
  fpa: {
    en: "Fuel Price Adjustment (FPA/FCA): difference between reference fuel cost and actual generation fuel cost from a prior month.",
    ur: "ایندھن کی قیمت میں اتار چڑھاؤ کی ایڈجسٹمنٹ (گزشتہ مہینے کے یونٹس پر لاگو)۔",
  },
  quarterly_adjustment: {
    en: "Uniform Quarterly Tariff Adjustment (QTA) approved by NEPRA to recover quarterly capacity and distribution variations.",
    ur: "سہ ماہی ٹیرف ایڈجسٹمنٹ جو نیپرا کی منظوری سے لاگو کی جاتی ہے۔",
  },
  surcharge: {
    en: "Financing / PHL / F.C. Surcharge levied per unit to service power-sector debt obligations.",
    ur: "اضافی سرچارج (PHL / FC) جو فی یونٹ وصول کیا جاتا ہے۔",
  },
  meter_rent: {
    en: "Monthly meter maintenance or service rent charged by the utility.",
    ur: "میٹر یا سروس کرایہ۔",
  },
  subsidy: {
    en: "Government of Pakistan tariff relief credit subtracted from your gross electricity charges.",
    ur: "حکومت پاکستان کی جانب سے دی جانے والی سبسڈی (بل میں رعایت)۔",
  },
  other: {
    en: "Miscellaneous utility charge line printed in the charges section.",
    ur: "بل کے چارجز سیکشن میں شامل دیگر چارجز۔",
  },
  gst: {
    en: "General Sales Tax levied on electricity charges and fuel adjustments.",
    ur: "جنرل سیلز ٹیکس (GST)۔",
  },
  electricity_duty: {
    en: "Provincial Electricity Duty (ED) calculated as a percentage of variable energy charges.",
    ur: "صوبائی الیکٹرسٹی ڈیوٹی (ED)۔",
  },
  income_tax: {
    en: "Advance / withholding Income Tax applied when the bill exceeds statutory thresholds or for non-filers.",
    ur: "انکم ٹیکس (مقررہ حد سے زائد بل پر لاگو)۔",
  },
  municipal_tax: {
    en: "Municipal / local utility tax such as KMC MUCT collected on behalf of local authorities.",
    ur: "میونسپل / بلدیاتی ٹیکس (مثلاً MUCT/KMC)۔",
  },
  other_tax: {
    en: "Additional government levies such as PTV Fee, Extra Tax, or Further Tax.",
    ur: "دیگر سرکاری ٹیکس مثلاً ٹی وی فیس، ایکسٹرا ٹیکس یا فردر ٹیکس۔",
  },
};

export function LineItemExplainer({
  typeKey,
  language = "en",
}: {
  typeKey: string;
  language?: "en" | "ur";
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const info = EXPLANATIONS[typeKey];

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

  if (!info) return null;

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
          dir={language === "ur" ? "rtl" : "ltr"}
          className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs leading-relaxed text-slate-100 shadow-xl"
        >
          <span className="block font-semibold text-teal-300 mb-0.5 uppercase tracking-wide text-[10px]">
            {typeKey.replace(/_/g, " ")}
          </span>
          {language === "ur" ? info.ur : info.en}
        </span>
      )}
    </span>
  );
}
