import {
  type ChargeItem,
  type ExtractedBill,
  type Level1Bill,
  Level1BillSchema,
  type TaxItem,
} from "./schemas";

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};

function expandTwoDigitYear(yy: string): string {
  const num = Number.parseInt(yy, 10);
  if (Number.isNaN(num)) return yy;
  return num >= 70 ? `19${yy.padStart(2, "0")}` : `20${yy.padStart(2, "0")}`;
}

/**
 * Normalizes printed date strings into YYYY-MM-DD when possible.
 * Returns null if empty/unparseable, or preserves valid YYYY-MM-DD.
 */
export function normalizeDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /^null$/i.test(trimmed)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // Match patterns like "22nd Sep 2026", "07-Apr-2026", "25 SEP 26", "21st Apr 2026", "08 OCT 26"
  const cleaned = trimmed
    .replace(/(\d+)(st|nd|rd|th)\b/gi, "$1")
    .replace(/[\/,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const dmyMatch = cleaned.match(
    /^(\d{1,2})[\s-]+([A-Za-z]+)[\s-]+(\d{2,4})$/
  );
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = MONTH_MAP[dmyMatch[2].toLowerCase()];
    const year =
      dmyMatch[3].length === 2 ? expandTwoDigitYear(dmyMatch[3]) : dmyMatch[3];
    if (month && /^\d{4}$/.test(year)) {
      return `${year}-${month}-${day}`;
    }
  }

  // DD-MM-YYYY or DD MM YYYY
  const numericDmy = cleaned.match(/^(\d{1,2})[\s-]+(\d{1,2})[\s-]+(\d{2,4})$/);
  if (numericDmy) {
    const day = numericDmy[1].padStart(2, "0");
    const month = numericDmy[2].padStart(2, "0");
    const year =
      numericDmy[3].length === 2
        ? expandTwoDigitYear(numericDmy[3])
        : numericDmy[3];
    if (
      Number.parseInt(month, 10) >= 1 &&
      Number.parseInt(month, 10) <= 12 &&
      Number.parseInt(day, 10) >= 1 &&
      Number.parseInt(day, 10) <= 31
    ) {
      return `${year}-${month}-${day}`;
    }
  }

  return null;
}

/**
 * Normalizes printed billing month into YYYY-MM when possible.
 */
export function normalizeYearMonth(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /^null$/i.test(trimmed)) return null;
  if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;

  // Handle YYYY-MM-DD by truncating
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);

  // Match "Apr-26", "SEP 26", "JUL 2026", "May 2025", "Aug26", "Sep25"
  const match = trimmed.match(/^([A-Za-z]+)[\s\-\/]*(\d{2,4})$/);
  if (match) {
    const month = MONTH_MAP[match[1].toLowerCase()];
    const year =
      match[2].length === 2 ? expandTwoDigitYear(match[2]) : match[2];
    if (month && /^\d{4}$/.test(year)) {
      return `${year}-${month}`;
    }
  }

  // Match "03/26" or "05-2026"
  const numMatch = trimmed.match(/^(\d{1,2})[\s\-\/]+(\d{2,4})$/);
  if (numMatch) {
    const m = numMatch[1].padStart(2, "0");
    const year =
      numMatch[2].length === 2
        ? expandTwoDigitYear(numMatch[2])
        : numMatch[2];
    if (Number.parseInt(m, 10) >= 1 && Number.parseInt(m, 10) <= 12) {
      return `${year}-${m}`;
    }
  }

  return null;
}

/**
 * Parses numeric amounts (e.g. "Rs. 19,964" -> 19964, "38209CR" -> -38209).
 */
export function sanitizeNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw || /^null$/i.test(raw) || /not\s+to\s+be\s+paid/i.test(raw)) {
      return null;
    }
    const isCredit = /cr$/i.test(raw) || /\bcr\b/i.test(raw);
    const cleaned = raw
      .replace(/pkr|rs\.?|cr|\s|,/gi, "")
      .replace(/[^\d.\-+]/g, "");
    if (!cleaned) return null;
    const parsed = Number.parseFloat(cleaned);
    if (!Number.isFinite(parsed)) return null;
    return isCredit && parsed > 0 ? -parsed : parsed;
  }
  return null;
}

/**
 * Normalizes provider strings (e.g. KESC / K-Electric -> KE).
 */
export function normalizeProvider(
  raw: string | null | undefined
): "KE" | "LESCO" | "IESCO" | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (upper.includes("KE") || upper.includes("K-ELECTRIC") || upper.includes("KESC")) {
    return "KE";
  }
  if (upper.includes("LESCO") || upper.includes("LAHORE")) {
    return "LESCO";
  }
  if (upper.includes("IESCO") || upper.includes("ISLAMABAD")) {
    return "IESCO";
  }
  return null;
}

/**
 * Strips any potential PII markers if accidentally returned in tariff/string fields.
 */
function stripPotentialPII(text: string | null | undefined): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  // Never allow CNIC patterns (XXXXX-XXXXXXX-X) in extracted string fields
  if (/\d{5}-\d{7}-\d/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Cleans and enforces strict Level 1 rules without inventing or recalculating amounts.
 */
export function sanitizeLevel1(input: Level1Bill): Level1Bill {
  const charges: ChargeItem[] = (input.charges ?? [])
    .map((c) => {
      const amount = sanitizeNumber(c.amount);
      if (amount === null || amount === 0) return null;
      // Subsidies must be negative per Section 5.2 & 5.4
      const signedAmount =
        c.type === "subsidy" && amount > 0 ? -amount : amount;
      return {
        type: c.type,
        amount: signedAmount,
      };
    })
    .filter((c): c is ChargeItem => c !== null);

  const taxes: TaxItem[] = (input.taxes ?? [])
    .map((t) => {
      const amount = sanitizeNumber(t.amount);
      if (amount === null || amount === 0) return null;
      return {
        type: t.type,
        amount,
      };
    })
    .filter((t): t is TaxItem => t !== null);

  const sanitized: Level1Bill = {
    provider: normalizeProvider(input.provider),
    tariff: stripPotentialPII(input.tariff),
    sanctioned_load_kw: sanitizeNumber(input.sanctioned_load_kw),
    bill_month: normalizeYearMonth(input.bill_month),
    reading_date: normalizeDate(input.reading_date),
    issue_date: normalizeDate(input.issue_date),
    due_date: normalizeDate(input.due_date),
    previous_reading: sanitizeNumber(input.previous_reading),
    current_reading: sanitizeNumber(input.current_reading),
    units_consumed: sanitizeNumber(input.units_consumed),
    charges,
    total_charges: sanitizeNumber(input.total_charges),
    taxes,
    total_taxes: sanitizeNumber(input.total_taxes),
    current_bill: sanitizeNumber(input.current_bill),
    arrears: sanitizeNumber(input.arrears),
    payable_within_due_date: sanitizeNumber(input.payable_within_due_date),
    payable_after_due_date: sanitizeNumber(input.payable_after_due_date),
  };

  // Validate against strict Level1BillSchema (exact 18 keys, exact types)
  return Level1BillSchema.parse(sanitized);
}

/**
 * Sanitizes both Level 1 and Extended context from the model output.
 */
export function sanitizeExtractedBill(raw: ExtractedBill): ExtractedBill {
  const level1 = sanitizeLevel1(raw.level1);

  const extended = {
    ...raw.extended,
    net_metering_benefit: sanitizeNumber(raw.extended.net_metering_benefit),
    deferred_amount: sanitizeNumber(raw.extended.deferred_amount),
    outstanding_installments: sanitizeNumber(
      raw.extended.outstanding_installments
    ),
    fpa_details: {
      ...raw.extended.fpa_details,
      amount: sanitizeNumber(raw.extended.fpa_details?.amount),
      units: sanitizeNumber(raw.extended.fpa_details?.units),
      rate: sanitizeNumber(raw.extended.fpa_details?.rate),
    },
    usage_history: (raw.extended.usage_history ?? []).map((entry) => ({
      ...entry,
      year_month:
        normalizeYearMonth(entry.year_month) ??
        normalizeYearMonth(entry.month),
      units: sanitizeNumber(entry.units),
      bill_amount: sanitizeNumber(entry.bill_amount),
      payment_amount: sanitizeNumber(entry.payment_amount),
    })),
    billing_payment_history: (raw.extended.billing_payment_history ?? []).map(
      (entry) => ({
        ...entry,
        billed_amount: sanitizeNumber(entry.billed_amount),
        pay_date: normalizeDate(entry.pay_date) ?? entry.pay_date,
        payment_amount: sanitizeNumber(entry.payment_amount),
      })
    ),
    late_payment_surcharges: (raw.extended.late_payment_surcharges ?? []).map(
      (slab) => ({
        ...slab,
        surcharge_amount: sanitizeNumber(slab.surcharge_amount),
        total_payable: sanitizeNumber(slab.total_payable),
      })
    ),
  };

  return {
    level1,
    extended,
  };
}
