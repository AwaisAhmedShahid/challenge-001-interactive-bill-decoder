# System Architecture — Utility Bill Decoder

This document describes the technical architecture, data contracts, domain rules for Pakistani utility bills (`KE`, `LESCO`, `IESCO`), and design decisions behind the Utility Bill Decoder.

---

## 1. High-Level Data Flow

Every entry point (Interactive Web UI, Batch UI, and CLI Batch Runner) routes through the **exact same pipeline** in `source/src/lib/pipeline/`:

```mermaid
flowchart LR
    UI["Web UI (/ & /batch)"] --> API["Next.js API Routes (/api/extract, /api/ask, /api/batch)"]
    CLI["CLI Script (scripts/generate-csvs.ts)"] --> BATCH["pipeline/batchRunner.ts"]
    API --> EXTRACT["pipeline/extractBill.ts"]
    API --> ASK["pipeline/answerQuestion.ts"]
    API --> BATCH
    BATCH --> EXTRACT
    BATCH --> ASK
    EXTRACT --> AI["ai-client.ts (Vercel AI SDK 7.1)"]
    EXTRACT --> SAN["sanitizer.ts (Date, PKR, CR, Subsidy, PII)"]
    ASK --> AI
    ASK --> TOOLS["math-tools.ts (Deterministic TypeScript Calculations)"]
    BATCH --> CACHE[".cache/ (extract & qa JSON)"]
    BATCH --> CSV["csv-parse / csv-stringify -> output/level1.csv & level2.csv"]
```

---

## 2. Core Architectural Separation: `level1` vs `extended`

A central design problem in this challenge is that **Level 1** requires a strict 18-field JSON schema with **no extra keys**, while **Level 2** questions require rich bill details (12/13-month usage history, payment history, net-metering indicators, Urdu FPA notes, and late-payment surcharge slabs) that are not in the Level 1 schema.

We solve this via `ExtractedBillSchema` in [schemas.ts](./source/src/lib/schemas.ts):

1. **`bill.level1` (`Level1BillSchema`)**:
   - Strictly contains the 18 challenge-specified fields:
     `provider`, `tariff`, `sanctioned_load_kw`, `bill_month`, `reading_date`, `issue_date`, `due_date`, `previous_reading`, `current_reading`, `units_consumed`, `charges`, `total_charges`, `taxes`, `total_taxes`, `current_bill`, `arrears`, `payable_within_due_date`, `payable_after_due_date`.
   - Serialized directly via `JSON.stringify(extractedBill.level1)` into `output/level1.csv`.
2. **`bill.extended` (`ExtendedContextSchema`)**:
   - Captures:
     - `connection_type` (`"standard" | "net_metering" | "unknown"`) & `net_metering_indicators`
     - `meter_readings_breakdown` (Peak, Off-Peak, Import, Export, MDI rows for ToU/solar meters)
     - `charge_lines_detailed` & `tax_lines_detailed` (original labels, units, rates for UI & explainers)
     - `fpa_details` (amount, applicable month, units, rate, and translated Urdu note)
     - `late_payment_surcharges` & `not_to_be_paid`
     - `usage_history` (12–13 months with `is_current_month` flag, units, bill amounts, payment amounts)
     - `billing_payment_history` (KE's 3-month `Billing & Payment History` table)
     - `urdu_notes_translated`

Both `level1` and `extended` are extracted in a single structured-output call (`Output.object({ schema: ExtractedBillSchema })`) and deterministically cleaned in [sanitizer.ts](./source/src/lib/sanitizer.ts).

---

## 3. Module-by-Module Breakdown

### `source/src/lib/`

| File | Responsibility | Key Exports |
| --- | --- | --- |
| [ai-client.ts](./source/src/lib/ai-client.ts) | Resolves provider (`openrouter`, `google`, `azure`, `openai`, `anthropic`), per-provider models & keys, non-secret status summary, and `MissingApiKeyError`. | `getLanguageModel`, `resolveAIConfig`, `getProviderStatuses`, `MissingApiKeyError` |
| [schemas.ts](./source/src/lib/schemas.ts) | Pure JSON-Schema-compatible Zod v4 definitions for `Level1BillSchema`, `ExtendedContextSchema`, and `ExtractedBillSchema`. | `Level1BillSchema`, `ExtractedBillSchema`, types |
| [prompts.ts](./source/src/lib/prompts.ts) | Versioned system prompts (`LEVEL1_PROMPT_VERSION`, `LEVEL2_PROMPT_VERSION`) encoding KE/LESCO/IESCO layout rules, Urdu translation, PII exclusion, and tool-use mandates. | `EXTRACTION_SYSTEM_PROMPT`, `QA_SYSTEM_PROMPT` |
| [sanitizer.ts](./source/src/lib/sanitizer.ts) | Post-extraction deterministic cleaner: normalizes `YYYY-MM-DD` and `YYYY-MM`, parses `Rs.`/`PKR`/`CR` amounts, enforces negative subsidies, strips zero lines, preserves duplicate charge types, and strips accidental CNIC patterns. | `sanitizeExtractedBill`, `sanitizeLevel1`, `normalizeDate`, `normalizeYearMonth`, `sanitizeNumber` |
| [math-tools.ts](./source/src/lib/math-tools.ts) | Deterministic calculation engine exposed as both pure functions (unit-testable) and Vercel AI SDK 7.1 `tool()` definitions. | `computeUsageSummary`, `analyzePayments`, `createBillMathTools` |
| [utils.ts](./source/src/lib/utils.ts) | Tailwind class merger (`cn`) and PKR currency formatter (`formatPKR`). | `cn`, `formatPKR` |

### `source/src/lib/pipeline/`

| File | Responsibility |
| --- | --- |
| [extractBill.ts](./source/src/lib/pipeline/extractBill.ts) | Calls `generateText` with `Output.object({ schema: ExtractedBillSchema })` and `temperature: 0`, then runs `sanitizeExtractedBill`. |
| [answerQuestion.ts](./source/src/lib/pipeline/answerQuestion.ts) | Calls `generateText` with `tools: createBillMathTools(bill)`, `stopWhen: stepCountIs(5)`, bill JSON context, and original image attachment; returns plain-English answer + `toolsUsed`. |
| [batchRunner.ts](./source/src/lib/pipeline/batchRunner.ts) | Reads `data/test/csv/level1.csv` & `level2.csv` templates, runs sequential extraction + Q&A with `.cache/`, `BATCH_DELAY_MS` pacing, and `429` exponential backoff (`10s → 20s → 40s`), and writes RFC-4180 UTF-8 CSVs via `csv-stringify`. |

### `source/src/app/` & `source/src/components/`

- **API Routes (`source/src/app/api/`):**
  - `POST /api/extract` ([extract/route.ts](./source/src/app/api/extract/route.ts)): Accepts `multipart/form-data` image upload (`png`/`jpeg`/`webp`), optional runtime provider/model/key overrides, returns `{ bill, provider, modelName }`.
  - `POST /api/ask` ([ask/route.ts](./source/src/app/api/ask/route.ts)): Validates `{ bill, question, imageBase64?, mimeType? }` with Zod and calls `answerBillQuestion`.
  - `POST /api/batch` ([batch/route.ts](./source/src/app/api/batch/route.ts)): Triggers `runBatchPipeline` on `data/test/` and returns row counts + logs.
  - `GET /api/providers` ([providers/route.ts](./source/src/app/api/providers/route.ts)): Returns non-secret `.env` configuration status and model presets for all 5 providers.
  - `GET /api/sample-bills` ([sample-bills/route.ts](./source/src/app/api/sample-bills/route.ts)): Lists and serves local images from `data/train/bills` and `data/test/bills` for one-click testing in the UI.
- **UI Pages & Components:**
  - `/` ([page.tsx](./source/src/app/page.tsx)): Responsive split-screen layout with [Navbar.tsx](./source/src/components/Navbar.tsx), [BillUploader.tsx](./source/src/components/BillUploader.tsx), [BillImageViewer.tsx](./source/src/components/BillImageViewer.tsx) (zoom, 90° rotation, fullscreen lightbox), [ExtractedBillView.tsx](./source/src/components/ExtractedBillView.tsx), [BillCompareView.tsx](./source/src/components/BillCompareView.tsx) (side-by-side comparison), [ChargesTaxesTables.tsx](./source/src/components/ChargesTaxesTables.tsx) + [LineItemExplainer.tsx](./source/src/components/LineItemExplainer.tsx) (EN/Urdu tooltips), [ConsumptionChart.tsx](./source/src/components/ConsumptionChart.tsx) (Recharts v3 bar chart + history table), and [BillChat.tsx](./source/src/components/BillChat.tsx).
  - `/batch` ([batch/page.tsx](./source/src/app/batch/page.tsx)): UI trigger for batch CSV generation with cache toggle.

---

## 4. Pakistani DISCO Domain Rules Encoded in the Pipeline

Inspecting the training bills (`IESCO_0004`, `KESC_0004`, `KESC_0008`, `LESCO_0005`, `LESCO_0006`) revealed critical layout differences handled explicitly by the prompts, sanitizer, and math tools:

1. **K-Electric (`KE`, file prefix `KESC_*`):**
   - `13 Month Usage History` displays **12 previous months + 1 current month bar**. `usage_history` flags the current bar with `is_current_month: true` so Q&As can distinguish "last 12 months" vs "including current month".
   - `Billing & Payment History` only prints **3 months** of billed/payment amounts. `analyzePayments()` explicitly reports `payment_history_months_shown: 3` and states this limitation instead of fabricating 12-month payment claims.
   - Multiple identical charge lines can occur (e.g., two `Uniform Quarterly Adjustment` rows in `KESC_0004`); both are preserved separately per Level 1 rules.
   - Net-metered KE bills mark `Customer Type: NM`, show `Net Metering Benefit`, and split `Electricity You Have Used` into 4 Off-Peak/Peak/Import rows.

2. **IESCO & LESCO:**
   - `BILL CHARGES BREAKDOWN (RS.)` prints `Total Electricity Charges`, `Subsidies` (recorded as negative `subsidy` in `charges[]`), `Net Electricity Charges` (`total_charges`), `Total FPA` (`fpa` in `charges[]`), and a single combined `Taxes` figure (`taxes: []`, `total_taxes: <amount>`).
   - **Urdu FPA/Subsidy Notes:** IESCO/LESCO bills often print the FPA month and unit count only in Urdu at the bottom (e.g., `IESCO_0004` specifies July 26 FPA of PKR 267 on 110 units). `EXTRACTION_SYSTEM_PROMPT` instructs extraction into `extended.fpa_details` and `extended.urdu_notes_translated`.
   - **Credits & `NOT TO BE PAID`:** Net-metered LESCO bills (`LESCO_0005`) print `54770CR` (`-54770`) for `payable_within_due_date` and `"NOT TO BE PAID"` (`null`) for `payable_after_due_date`.
   - **Arrears Notation:** Formats like `39411 / 2` (`LESCO_0006`) represent PKR `39,411` arrears; `L.P SURCHARGE` lists two slabs (`Upto` and `After`), where `payable_after_due_date` always takes the highest value.

---

## 5. Level 2 Math Tools Reference

| Tool | Answers / Supports |
| --- | --- |
| `summarize_usage_history` | 12-month average & peak (Q2, Q6), threshold counts (e.g., `> 200` units), same-month-last-year YoY diff (Q5), Summer Jun–Aug vs Winter Dec–Feb total & average diffs (Q7), last 3 months trend (Q9), next-month forecasts (Q10), and annual monthly bill average (Q11). |
| `analyze_payment_history` | Inspects 12-month `BILL (RS.)` vs `PAYMENT (RS.)` (IESCO/LESCO) or 3-month KE `Billing & Payment History` to flag `0`, blank, or partial payments (Q8). |
| `analyze_taxes_and_charges` | Computes exact charge/tax sums, tax percentage of `current_bill`, and late-payment surcharge differences (Q4). |
| `estimate_bill_for_units` | Computes proportional and fixed+variable rough bill estimates for target units (e.g., last month's units for Q12) with explicit caveats. |
| `calculate_arithmetic` | General exact arithmetic (`add`, `subtract`, `multiply`, `divide`, `percentage`, `average`) for ad-hoc user questions in the web chat. |

---

## 6. How to Extend Safely

- **Add a new charge/tax classification:** Update `ChargeTypeEnum` / `TaxTypeEnum` in `schemas.ts`, `EXTRACTION_SYSTEM_PROMPT` in `prompts.ts`, and `EXPLANATIONS` in `LineItemExplainer.tsx`.
- **Add a new LLM provider:** Add a case to `SupportedProvider`, `DEFAULT_MODELS`, and `getLanguageModel` in `ai-client.ts`, plus the dropdown option in `page.tsx`.
- **Modify prompts:** Bump `LEVEL1_PROMPT_VERSION` or `LEVEL2_PROMPT_VERSION` in `prompts.ts`—this automatically invalidates stale `.cache/` entries on the next batch run.
