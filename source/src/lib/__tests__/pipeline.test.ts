import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import {
  getProviderStatuses,
  isAllowedChallengeModel,
  resolveAIConfig,
} from "../ai-client";
import { analyzePayments, computeUsageSummary } from "../math-tools";
import { isRateLimitError, withRetry } from "../pipeline/batchRunner";
import {
  normalizeDate,
  normalizeProvider,
  normalizeYearMonth,
  sanitizeLevel1,
  sanitizeNumber,
} from "../sanitizer";
import type { ExtractedBill } from "../schemas";

test("date and year-month normalization matches challenge rules", () => {
  assert.equal(normalizeDate("22nd Sep 2026"), "2026-09-22");
  assert.equal(normalizeDate("07-Apr-2026"), "2026-04-07");
  assert.equal(normalizeDate("25 SEP 26"), "2026-09-25");
  assert.equal(normalizeYearMonth("MAR 2026"), "2026-03");
  assert.equal(normalizeYearMonth("Apr-26"), "2026-04");
  assert.equal(normalizeYearMonth("SEP 26"), "2026-09");
});

test("number sanitization handles PKR labels, commas, and CR credits", () => {
  assert.equal(sanitizeNumber("Rs. 19,964"), 19964);
  assert.equal(sanitizeNumber("38209CR"), -38209);
  assert.equal(sanitizeNumber("NOT TO BE PAID"), null);
  assert.equal(normalizeProvider("KESC_0008"), "KE");
  assert.equal(normalizeProvider("LAHORE ELECTRIC SUPPLY COMPANY"), "LESCO");
});

test("sanitizeLevel1 enforces negative subsidies, skips zero lines, and preserves duplicate charge types", () => {
  const sanitized = sanitizeLevel1({
    provider: "KE",
    tariff: "A1-R",
    sanctioned_load_kw: 10,
    bill_month: "Jun-26",
    reading_date: "25-Jun-26",
    issue_date: "29-Jun-2026",
    due_date: "13th Jul 2026",
    previous_reading: null,
    current_reading: null,
    units_consumed: 901,
    charges: [
      { type: "fixed", amount: 3375 },
      { type: "quarterly_adjustment", amount: -1442.74 },
      { type: "quarterly_adjustment", amount: 61.1 },
      { type: "subsidy", amount: 3332 },
      { type: "other", amount: 0 },
    ],
    total_charges: 38098.01,
    taxes: [
      { type: "electricity_duty", amount: 520.85 },
      { type: "gst", amount: 6951.39 },
    ],
    total_taxes: 7472.24,
    current_bill: 45570.25,
    arrears: -91877.02,
    payable_within_due_date: 0,
    payable_after_due_date: 0,
  });

  assert.equal(sanitized.bill_month, "2026-06");
  assert.equal(sanitized.due_date, "2026-07-13");
  assert.equal(sanitized.charges.length, 4);
  assert.equal(sanitized.charges[3].amount, -3332);
  assert.equal(
    sanitized.charges.filter((c) => c.type === "quarterly_adjustment").length,
    2
  );
});

test("math tools accurately compute KESC_0008 usage summary and IESCO payment gaps", () => {
  const sampleBill: ExtractedBill = {
    level1: {
      provider: "KE",
      tariff: "A1-R",
      sanctioned_load_kw: 3,
      bill_month: "2026-04",
      reading_date: "2026-04-03",
      issue_date: "2026-04-07",
      due_date: "2026-04-21",
      previous_reading: 8819,
      current_reading: 8970,
      units_consumed: 151,
      charges: [
        { type: "fixed", amount: 900 },
        { type: "energy", amount: 1054 },
        { type: "energy", amount: 663.51 },
        { type: "quarterly_adjustment", amount: 52.91 },
        { type: "fpa", amount: 125.27 },
        { type: "surcharge", amount: 64.93 },
      ],
      total_charges: 2860.62,
      taxes: [
        { type: "electricity_duty", amount: 29.41 },
        { type: "gst", amount: 520.21 },
        { type: "municipal_tax", amount: 20 },
      ],
      total_taxes: 569.62,
      current_bill: 3430.24,
      arrears: -0.53,
      payable_within_due_date: 3430,
      payable_after_due_date: 3716,
    },
    extended: {
      connection_type: "standard",
      net_metering_indicators: [],
      net_metering_benefit: null,
      meter_readings_breakdown: [],
      charge_lines_detailed: [],
      tax_lines_detailed: [],
      fpa_details: {
        amount: 125.27,
        month_label: "Feb-26",
        units: 88,
        rate: 1.4235,
        source_note: "FCA :Feb-26",
      },
      late_payment_surcharges: [],
      not_to_be_paid: false,
      usage_history: [
        { month: "Apr 2025", year_month: "2025-04", status: null, units: 141, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "May 2025", year_month: "2025-05", status: null, units: 138, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Jun 2025", year_month: "2025-06", status: null, units: 197, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Jul 2025", year_month: "2025-07", status: null, units: 239, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Aug 2025", year_month: "2025-08", status: null, units: 203, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Sep 2025", year_month: "2025-09", status: null, units: 176, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Oct 2025", year_month: "2025-10", status: null, units: 173, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Nov 2025", year_month: "2025-11", status: null, units: 187, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Dec 2025", year_month: "2025-12", status: null, units: 124, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Jan 2026", year_month: "2026-01", status: null, units: 96, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Feb 2026", year_month: "2026-02", status: null, units: 88, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Mar 2026", year_month: "2026-03", status: null, units: 115, bill_amount: null, payment_amount: null, is_current_month: false },
        { month: "Apr 2026", year_month: "2026-04", status: null, units: 151, bill_amount: 3430.24, payment_amount: null, is_current_month: true },
      ],
      billing_payment_history: [
        { month_label: "03/26", billed_amount: 2577.31, pay_date: "2026-03-16", payment_amount: 2577 },
        { month_label: "02/26", billed_amount: 2782.51, pay_date: "2026-02-19", payment_amount: 2783 },
        { month_label: "01/26", billed_amount: 2780.55, pay_date: "2026-01-15", payment_amount: 2780 },
      ],
      payment_history_months_shown: 3,
      deferred_amount: null,
      outstanding_installments: null,
      urdu_notes_translated: [],
      energy_vs_tax_split: { energy_percent: 83.39, tax_percent: 16.61 },
    },
  };

  const summary = computeUsageSummary(sampleBill, 200);
  assert.equal(summary.previous_months_count, 12);
  assert.equal(summary.above_threshold?.previous_count, 2);
  assert.equal(summary.highest_previous_month?.month, "Jul 2025");
  assert.equal(summary.highest_previous_month?.units, 239);
  assert.equal(summary.same_month_last_year?.difference, 10);
  assert.equal(
    summary.summer_vs_winter_previous_months.total_difference_summer_minus_winter,
    331
  );

  const payments = analyzePayments(sampleBill);
  assert.equal(payments.payment_history_months_shown, 3);
  assert.equal(payments.source, "ke_billing_and_payment_history_only");
});

test("csv-stringify produces RFC-4180 doubled quotes for single-line Level 1 JSON", () => {
  const json = JSON.stringify({ provider: "KE", tariff: "A1-R" });
  const csv = stringify([{ bill_id: "KESC_0008", json }], {
    header: true,
    columns: ["bill_id", "json"],
  });
  assert.match(csv, /KESC_0008,"\{""provider"":""KE"",""tariff"":""A1-R""\}"/);
  const parsed = parse(csv, { columns: true }) as Array<{
    bill_id: string;
    json: string;
  }>;
  assert.deepEqual(JSON.parse(parsed[0].json), {
    provider: "KE",
    tariff: "A1-R",
  });
});

test("resolveAIConfig enforces allowed challenge models and isolates provider keys", () => {
  const prevEnv = { ...process.env };
  try {
    assert.equal(isAllowedChallengeModel("gemini-3.5-flash"), true);
    assert.equal(isAllowedChallengeModel("google/gemini-3.5-flash-lite"), true);
    assert.equal(isAllowedChallengeModel("anthropic/claude-haiku-4.5"), true);
    assert.equal(isAllowedChallengeModel("gpt-4.1-mini"), true);
    assert.equal(isAllowedChallengeModel("gpt-5-mini"), true);
    assert.equal(isAllowedChallengeModel("gpt-4o"), false);

    process.env.MODEL_PROVIDER = "google";
    process.env.MODEL_NAME = "gemini-3.5-flash";
    process.env.QA_MODEL_NAME = "gemini-3.5-flash-lite";
    process.env.API_KEY = "test-key-123";

    const extractCfg = resolveAIConfig({ role: "extract" });
    const qaCfg = resolveAIConfig({ role: "qa" });
    assert.equal(extractCfg.modelName, "gemini-3.5-flash");
    assert.equal(qaCfg.modelName, "gemini-3.5-flash-lite");

    process.env.OPENROUTER_API_KEY = "or-key";
    const openrouterCfg = resolveAIConfig({
      provider: "openrouter",
      modelName: "",
      role: "qa",
    });
    assert.equal(openrouterCfg.provider, "openrouter");
    assert.equal(openrouterCfg.modelName, "google/gemini-3.5-flash-lite");
    assert.equal(openrouterCfg.apiKey, "or-key");

    // Switching to OpenAI without OPENAI_API_KEY must NOT inherit Google's API_KEY
    assert.throws(
      () => resolveAIConfig({ provider: "openai", role: "extract" }),
      /Missing or placeholder API key for provider "openai"/
    );

    // Disallowed model must be rejected unless ALLOW_UNLISTED_MODELS=true
    assert.throws(
      () =>
        resolveAIConfig({
          provider: "openrouter",
          modelName: "gpt-4o",
          role: "extract",
        }),
      /not on the challenge allowed model list/
    );

    // Switching to Azure or Gemini uses each provider's own key & default without leaking openrouter MODEL_NAME
    process.env.MODEL_PROVIDER = "openrouter";
    process.env.MODEL_NAME = "google/gemini-3.5-flash";
    process.env.GEMINI_API_KEY = "gem-key";
    process.env.AZURE_OPENAI_API_KEY = "az-key";
    process.env.AZURE_OPENAI_ENDPOINT = "https://my-res.openai.azure.com";

    const gemCfg = resolveAIConfig({ provider: "google", role: "extract" });
    assert.equal(gemCfg.apiKey, "gem-key");
    assert.equal(gemCfg.modelName, "gemini-3.5-flash");

    const azCfg = resolveAIConfig({ provider: "azure", role: "extract" });
    assert.equal(azCfg.apiKey, "az-key");
    assert.equal(azCfg.modelName, "gpt-4.1-mini");
    assert.equal(azCfg.azureEndpoint, "https://my-res.openai.azure.com");

    const statuses = getProviderStatuses();
    assert.equal(statuses.activeProvider, "openrouter");
    assert.equal(statuses.providers.find((p) => p.id === "google")?.configured, true);
    assert.equal(statuses.providers.find((p) => p.id === "azure")?.configured, true);
    assert.equal(statuses.providers.find((p) => p.id === "openai")?.configured, false);
  } finally {
    process.env = prevEnv;
  }
});

test("isRateLimitError and withRetry handle 429 RESOURCE_EXHAUSTED backoff", async () => {
  assert.equal(isRateLimitError(new Error("429 RESOURCE_EXHAUSTED")), true);
  assert.equal(isRateLimitError(new Error("Syntax error")), false);

  let attempts = 0;
  const result = await withRetry(
    async () => {
      attempts += 1;
      if (attempts < 2) {
        throw new Error("429 RESOURCE_EXHAUSTED");
      }
      return "ok";
    },
    2,
    { rateLimitBaseDelayMs: 5, transientBaseDelayMs: 5 }
  );
  assert.equal(result, "ok");
  assert.equal(attempts, 2);
});
