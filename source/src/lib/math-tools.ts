import { tool } from "ai";
import { z } from "zod";
import type { ExtractedBill, UsageHistoryEntry } from "./schemas";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getMonthNumber(entry: UsageHistoryEntry): number | null {
  if (entry.year_month && /^\d{4}-\d{2}$/.test(entry.year_month)) {
    return Number.parseInt(entry.year_month.slice(5, 7), 10);
  }
  const m = entry.month.toLowerCase();
  if (m.includes("jan")) return 1;
  if (m.includes("feb")) return 2;
  if (m.includes("mar")) return 3;
  if (m.includes("apr")) return 4;
  if (m.includes("may")) return 5;
  if (m.includes("jun")) return 6;
  if (m.includes("jul")) return 7;
  if (m.includes("aug")) return 8;
  if (m.includes("sep")) return 9;
  if (m.includes("oct")) return 10;
  if (m.includes("nov")) return 11;
  if (m.includes("dec")) return 12;
  return null;
}

export function computeUsageSummary(
  bill: ExtractedBill,
  threshold?: number
) {
  const history = bill.extended.usage_history ?? [];
  const prevMonths = history.filter((h) => !h.is_current_month);
  const currentInHistory = history.find((h) => h.is_current_month);
  const currentUnits =
    bill.level1.units_consumed ?? currentInHistory?.units ?? null;

  const prevWithUnits = prevMonths.filter(
    (h): h is UsageHistoryEntry & { units: number } =>
      typeof h.units === "number" && Number.isFinite(h.units)
  );
  const allWithUnits = history.filter(
    (h): h is UsageHistoryEntry & { units: number } =>
      typeof h.units === "number" && Number.isFinite(h.units)
  );

  const prevSum = prevWithUnits.reduce((acc, h) => acc + h.units, 0);
  const prevAvg =
    prevWithUnits.length > 0 ? round2(prevSum / prevWithUnits.length) : null;

  const allSum = allWithUnits.reduce((acc, h) => acc + h.units, 0);
  const allAvg =
    allWithUnits.length > 0 ? round2(allSum / allWithUnits.length) : null;

  const maxPrev =
    prevWithUnits.length > 0
      ? prevWithUnits.reduce((a, b) => (b.units > a.units ? b : a))
      : null;
  const maxAll =
    allWithUnits.length > 0
      ? allWithUnits.reduce((a, b) => (b.units > a.units ? b : a))
      : null;

  // Threshold count
  const aboveThresholdPrev =
    threshold !== undefined
      ? prevWithUnits.filter((h) => h.units > threshold)
      : [];
  const aboveThresholdAll =
    threshold !== undefined
      ? allWithUnits.filter((h) => h.units > threshold)
      : [];

  // Same month last year comparison
  const currentMonthNum = bill.level1.bill_month
    ? Number.parseInt(bill.level1.bill_month.slice(5, 7), 10)
    : null;
  const sameMonthLastYear =
    currentMonthNum !== null
      ? prevWithUnits.find((h) => getMonthNumber(h) === currentMonthNum) ?? null
      : null;

  const yoyDiff =
    currentUnits !== null && sameMonthLastYear !== null
      ? round2(currentUnits - sameMonthLastYear.units)
      : null;
  const yoyPct =
    yoyDiff !== null && sameMonthLastYear && sameMonthLastYear.units !== 0
      ? round2((yoyDiff / Math.abs(sameMonthLastYear.units)) * 100)
      : null;

  // Summer (Jun=6, Jul=7, Aug=8) vs Winter (Dec=12, Jan=1, Feb=2)
  const summerPrev = prevWithUnits.filter((h) => {
    const m = getMonthNumber(h);
    return m === 6 || m === 7 || m === 8;
  });
  const winterPrev = prevWithUnits.filter((h) => {
    const m = getMonthNumber(h);
    return m === 12 || m === 1 || m === 2;
  });
  const summerTotal = summerPrev.reduce((a, b) => a + b.units, 0);
  const winterTotal = winterPrev.reduce((a, b) => a + b.units, 0);
  const summerAvg =
    summerPrev.length > 0 ? round2(summerTotal / summerPrev.length) : null;
  const winterAvg =
    winterPrev.length > 0 ? round2(winterTotal / winterPrev.length) : null;

  // Last 3 months trend (previous months tail, plus with current)
  const last3Prev = prevWithUnits.slice(-3);
  const last3WithCurrent =
    currentUnits !== null
      ? [
          ...prevWithUnits.slice(-2),
          {
            month: bill.level1.bill_month ?? "Current",
            year_month: bill.level1.bill_month,
            status: null,
            units: currentUnits,
            bill_amount: bill.level1.current_bill,
            payment_amount: null,
            is_current_month: true,
          },
        ]
      : last3Prev;

  function describeTrend(entries: Array<{ month: string; units: number }>) {
    if (entries.length < 2) return "insufficient_data";
    const diffs: number[] = [];
    for (let i = 1; i < entries.length; i++) {
      diffs.push(entries[i].units - entries[i - 1].units);
    }
    const allUp = diffs.every((d) => d > 0);
    const allDown = diffs.every((d) => d < 0);
    const netChange = entries[entries.length - 1].units - entries[0].units;
    return {
      months: entries.map((e) => ({ month: e.month, units: e.units })),
      step_changes: diffs,
      net_change: round2(netChange),
      direction: allUp
        ? "strictly_up"
        : allDown
          ? "strictly_down"
          : netChange > 0
            ? "overall_up_mixed"
            : netChange < 0
              ? "overall_down_mixed"
              : "flat",
    };
  }

  // Monthly bill cost average for Q11
  const historyWithBills = prevMonths.filter(
    (h): h is UsageHistoryEntry & { bill_amount: number } =>
      typeof h.bill_amount === "number" && Number.isFinite(h.bill_amount)
  );
  const keBillingHistory = bill.extended.billing_payment_history ?? [];
  const keBills = keBillingHistory.filter(
    (b): b is typeof b & { billed_amount: number } =>
      typeof b.billed_amount === "number" && Number.isFinite(b.billed_amount)
  );

  let billAmountSource: string = "none";
  let billAmountCount = 0;
  let billAmountTotal = 0;
  let billAmountAverage: number | null = null;

  if (historyWithBills.length > 0) {
    billAmountSource = "12_month_bill_history";
    billAmountCount = historyWithBills.length;
    billAmountTotal = round2(
      historyWithBills.reduce((a, b) => a + b.bill_amount, 0)
    );
    billAmountAverage = round2(billAmountTotal / billAmountCount);
  } else if (keBills.length > 0) {
    billAmountSource = "ke_3_month_billing_history_only";
    billAmountCount = keBills.length;
    billAmountTotal = round2(
      keBills.reduce((a, b) => a + b.billed_amount, 0)
    );
    billAmountAverage = round2(billAmountTotal / billAmountCount);
  }

  // Linear trend & seasonal forecast for Q10
  let nextMonthEstimate: {
    average_12m: number | null;
    recent_3m_average: number | null;
    next_calendar_month_last_year: { month: string; units: number } | null;
    linear_trend_next: number | null;
  } = {
    average_12m: prevAvg,
    recent_3m_average:
      last3Prev.length > 0
        ? round2(
            last3Prev.reduce((a, b) => a + b.units, 0) / last3Prev.length
          )
        : null,
    next_calendar_month_last_year: null,
    linear_trend_next: null,
  };

  if (currentMonthNum !== null) {
    const nextMonthNum = currentMonthNum === 12 ? 1 : currentMonthNum + 1;
    const matchNext = prevWithUnits.find(
      (h) => getMonthNumber(h) === nextMonthNum
    );
    if (matchNext) {
      nextMonthEstimate.next_calendar_month_last_year = {
        month: matchNext.month,
        units: matchNext.units,
      };
    }
  }
  if (prevWithUnits.length >= 3) {
    const n = prevWithUnits.length;
    let sumX = 0,
      sumY = 0,
      sumXY = 0,
      sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += prevWithUnits[i].units;
      sumXY += i * prevWithUnits[i].units;
      sumXX += i * i;
    }
    const denom = n * sumXX - sumX * sumX;
    if (denom !== 0) {
      const slope = (n * sumXY - sumX * sumY) / denom;
      const intercept = (sumY - slope * sumX) / n;
      nextMonthEstimate.linear_trend_next = round2(intercept + slope * n);
    }
  }

  return {
    previous_months_count: prevWithUnits.length,
    total_previous_units: round2(prevSum),
    average_previous_units: prevAvg,
    all_months_including_current_count: allWithUnits.length,
    average_including_current_units: allAvg,
    current_month_units: currentUnits,
    current_vs_previous_average_diff:
      currentUnits !== null && prevAvg !== null
        ? round2(currentUnits - prevAvg)
        : null,
    current_vs_previous_average_pct:
      currentUnits !== null && prevAvg !== null && prevAvg !== 0
        ? round2(((currentUnits - prevAvg) / Math.abs(prevAvg)) * 100)
        : null,
    highest_previous_month: maxPrev
      ? { month: maxPrev.month, units: maxPrev.units }
      : null,
    highest_including_current: maxAll
      ? {
          month: maxAll.month,
          units: maxAll.units,
          is_current_month: maxAll.is_current_month,
        }
      : null,
    above_threshold:
      threshold !== undefined
        ? {
            threshold,
            previous_months_matching: aboveThresholdPrev.map((m) => ({
              month: m.month,
              units: m.units,
            })),
            previous_count: aboveThresholdPrev.length,
            all_months_matching: aboveThresholdAll.map((m) => ({
              month: m.month,
              units: m.units,
            })),
            all_count: aboveThresholdAll.length,
          }
        : null,
    same_month_last_year: sameMonthLastYear
      ? {
          month: sameMonthLastYear.month,
          units: sameMonthLastYear.units,
          current_units: currentUnits,
          difference: yoyDiff,
          percent_change: yoyPct,
        }
      : null,
    summer_vs_winter_previous_months: {
      summer_months: summerPrev.map((m) => ({
        month: m.month,
        units: m.units,
      })),
      summer_total: round2(summerTotal),
      summer_average: summerAvg,
      winter_months: winterPrev.map((m) => ({
        month: m.month,
        units: m.units,
      })),
      winter_total: round2(winterTotal),
      winter_average: winterAvg,
      total_difference_summer_minus_winter: round2(summerTotal - winterTotal),
      average_difference_summer_minus_winter:
        summerAvg !== null && winterAvg !== null
          ? round2(summerAvg - winterAvg)
          : null,
    },
    last_3_months_previous_only: describeTrend(last3Prev),
    last_3_months_including_current: describeTrend(last3WithCurrent),
    monthly_bill_cost_summary: {
      source: billAmountSource,
      months_count: billAmountCount,
      total_billed_amount: billAmountTotal,
      average_monthly_bill: billAmountAverage,
      current_bill: bill.level1.current_bill,
    },
    next_month_units_estimates: nextMonthEstimate,
  };
}

export function analyzePayments(bill: ExtractedBill) {
  const history = (bill.extended.usage_history ?? []).filter(
    (h) => !h.is_current_month
  );
  const keBilling = bill.extended.billing_payment_history ?? [];

  const withBillAndPay = history.filter((h) => h.bill_amount !== null);
  if (withBillAndPay.length > 0) {
    const unpaidOrBlank = withBillAndPay.filter(
      (h) => h.payment_amount === null || h.payment_amount === 0
    );
    const partial = withBillAndPay.filter(
      (h) =>
        h.payment_amount !== null &&
        h.payment_amount > 0 &&
        h.bill_amount !== null &&
        h.bill_amount > 0 &&
        h.payment_amount < h.bill_amount - 1
    );
    const paidInFullOrOver = withBillAndPay.filter(
      (h) =>
        h.payment_amount !== null &&
        ((h.bill_amount !== null && h.bill_amount <= 0) ||
          (h.bill_amount !== null && h.payment_amount >= h.bill_amount - 1))
    );

    return {
      payment_history_months_shown: withBillAndPay.length,
      source: "12_month_bill_history",
      paid_count: paidInFullOrOver.length,
      partial_count: partial.length,
      unpaid_or_blank_count: unpaidOrBlank.length,
      unpaid_or_blank_months: unpaidOrBlank.map((m) => ({
        month: m.month,
        bill_amount: m.bill_amount,
        payment_amount: m.payment_amount,
      })),
      partial_months: partial.map((m) => ({
        month: m.month,
        bill_amount: m.bill_amount,
        payment_amount: m.payment_amount,
      })),
      arrears_on_current_bill: bill.level1.arrears,
    };
  }

  if (keBilling.length > 0) {
    const unpaidOrBlank = keBilling.filter(
      (b) => b.payment_amount === null || b.payment_amount === 0
    );
    return {
      payment_history_months_shown: keBilling.length,
      source: "ke_billing_and_payment_history_only",
      note: "This K-Electric bill only prints payment history for the last 3 billing cycles, not 12 months.",
      records: keBilling,
      unpaid_or_blank_count: unpaidOrBlank.length,
      arrears_on_current_bill: bill.level1.arrears,
    };
  }

  return {
    payment_history_months_shown: 0,
    source: "none",
    note: "No payment history table is printed or readable on this bill.",
    arrears_on_current_bill: bill.level1.arrears,
  };
}

export function createBillMathTools(bill: ExtractedBill) {
  return {
    summarize_usage_history: tool({
      description:
        "Compute exact statistics from the bill's 12/13-month usage and billing history: averages, highest month, threshold counts, same-month-last-year comparison, summer vs winter comparison, last 3 months trend, average monthly bill cost, and next-month unit estimates.",
      inputSchema: z.object({
        threshold_units: z
          .number()
          .optional()
          .describe(
            "Optional unit threshold to count how many months exceeded this number of units."
          ),
      }),
      execute: async ({ threshold_units }) => {
        return computeUsageSummary(bill, threshold_units);
      },
    }),

    analyze_payment_history: tool({
      description:
        "Inspect the bill's payment history table (12 months on IESCO/LESCO or 3 months on KE) to determine whether every shown bill was paid, partially paid, unpaid (0), or left blank.",
      inputSchema: z.object({}),
      execute: async () => {
        return analyzePayments(bill);
      },
    }),

    analyze_taxes_and_charges: tool({
      description:
        "Compute exact sums and percentages of charges and taxes relative to current_bill, payable_within_due_date, and payable_after_due_date.",
      inputSchema: z.object({}),
      execute: async () => {
        const chargesSum = round2(
          bill.level1.charges.reduce((acc, c) => acc + c.amount, 0)
        );
        const taxesSum = round2(
          bill.level1.taxes.reduce((acc, t) => acc + t.amount, 0)
        );
        const totalTaxes = bill.level1.total_taxes ?? taxesSum;
        const currentBill = bill.level1.current_bill;
        const taxPctOfCurrent =
          currentBill && currentBill !== 0
            ? round2((totalTaxes / currentBill) * 100)
            : null;
        const chargesPctOfCurrent =
          currentBill && currentBill !== 0 && bill.level1.total_charges !== null
            ? round2((bill.level1.total_charges / currentBill) * 100)
            : null;

        const lateSurchargeMax =
          bill.level1.payable_within_due_date !== null &&
          bill.level1.payable_after_due_date !== null
            ? round2(
                bill.level1.payable_after_due_date -
                  bill.level1.payable_within_due_date
              )
            : null;

        return {
          charges_lines: bill.level1.charges,
          computed_charges_sum: chargesSum,
          printed_total_charges: bill.level1.total_charges,
          taxes_lines: bill.level1.taxes,
          computed_taxes_sum: taxesSum,
          printed_total_taxes: bill.level1.total_taxes,
          current_bill: currentBill,
          tax_percent_of_current_bill: taxPctOfCurrent,
          charges_percent_of_current_bill: chargesPctOfCurrent,
          payable_within_due_date: bill.level1.payable_within_due_date,
          payable_after_due_date: bill.level1.payable_after_due_date,
          max_late_surcharge_diff: lateSurchargeMax,
          late_payment_slabs: bill.extended.late_payment_surcharges,
          not_to_be_paid: bill.extended.not_to_be_paid,
        };
      },
    }),

    estimate_bill_for_units: tool({
      description:
        "Estimate a rough bill for a target number of units (for example, last month's units) using the current bill's effective rate, fixed charges decomposition, and last month's printed bill if available.",
      inputSchema: z.object({
        target_units: z
          .number()
          .describe("Target electricity units to estimate the bill for."),
      }),
      execute: async ({ target_units }) => {
        const currentUnits = bill.level1.units_consumed;
        const currentBill = bill.level1.current_bill;
        const prevMonths = (bill.extended.usage_history ?? []).filter(
          (h) => !h.is_current_month
        );
        const lastMonth =
          prevMonths.length > 0 ? prevMonths[prevMonths.length - 1] : null;

        const fixedCharges = round2(
          bill.level1.charges
            .filter((c) => c.type === "fixed" || c.type === "meter_rent")
            .reduce((acc, c) => acc + c.amount, 0)
        );

        let proportionalEstimate: number | null = null;
        let effectiveRatePerUnit: number | null = null;
        let fixedPlusVariableEstimate: number | null = null;

        if (
          currentUnits !== null &&
          currentUnits > 0 &&
          currentBill !== null
        ) {
          effectiveRatePerUnit = round2(currentBill / currentUnits);
          proportionalEstimate = round2(
            (currentBill / currentUnits) * target_units
          );
          const variableTotal = currentBill - fixedCharges;
          const variableRate = variableTotal / currentUnits;
          fixedPlusVariableEstimate = round2(
            fixedCharges + variableRate * target_units
          );
        }

        return {
          target_units,
          current_units: currentUnits,
          current_bill: currentBill,
          fixed_charges_extracted: fixedCharges,
          effective_rate_per_unit: effectiveRatePerUnit,
          proportional_estimate_pkr: proportionalEstimate,
          fixed_plus_variable_estimate_pkr: fixedPlusVariableEstimate,
          last_month_printed_entry: lastMonth
            ? {
                month: lastMonth.month,
                units: lastMonth.units,
                printed_bill_amount: lastMonth.bill_amount,
              }
            : null,
          caveat:
            "This is an estimate because Pakistani electricity tariffs use tiered unit slabs, and FPA, quarterly adjustments, subsidies, and taxes vary by month.",
        };
      },
    }),

    calculate_arithmetic: tool({
      description:
        "Perform exact arithmetic (add, subtract, multiply, divide, percentage, average) on numbers from the bill.",
      inputSchema: z.object({
        operation: z.enum([
          "add",
          "subtract",
          "multiply",
          "divide",
          "percentage",
          "average",
        ]),
        values: z.array(z.number()).min(1),
      }),
      execute: async ({ operation, values }) => {
        let result: number | null = null;
        switch (operation) {
          case "add":
            result = round2(values.reduce((a, b) => a + b, 0));
            break;
          case "subtract":
            result = round2(
              values.slice(1).reduce((a, b) => a - b, values[0])
            );
            break;
          case "multiply":
            result = round2(values.reduce((a, b) => a * b, 1));
            break;
          case "divide":
            result =
              values.length >= 2 && values[1] !== 0
                ? round2(values[0] / values[1])
                : null;
            break;
          case "percentage":
            result =
              values.length >= 2 && values[1] !== 0
                ? round2((values[0] / values[1]) * 100)
                : null;
            break;
          case "average":
            result = round2(
              values.reduce((a, b) => a + b, 0) / values.length
            );
            break;
        }
        return { operation, values, result };
      },
    }),
  };
}
