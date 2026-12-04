# AI Prompts & Development Trajectory Log

## 1. Coding Agent & Development Trajectory

- **Agent Used:** Antigravity
- **Key Trajectory Milestones:**
  1. Inspected `details.md`, `AI App Challenge — Participant Guide.pdf`, the 5 training bills (`IESCO_0004`, `KESC_0004`, `KESC_0008`, `LESCO_0005`, `LESCO_0006`), and the CSV templates (`level1.csv`, `level2.csv` with 120 questions).
  2. Identified critical domain nuances from the training bills:
     - Net-metering bills (`KESC_0004`, `LESCO_0005`) with `Customer Type: NM`, `NET METERING CONNECTION`, 4-row ToU/Export meter registers, negative `CR` balances, and `"NOT TO BE PAID"` late-payment boxes.
     - Duplicate charge lines (two `Uniform Quarterly Adjustment` entries on `KESC_0004`).
     - Urdu notes on IESCO bills specifying the exact FPA month and units (e.g., `IESCO_0004` Urdu footer noting July 26 FPA of PKR 267 on 110 units).
     - KE bills showing 13 bars in `13 Month Usage History` (12 previous + current) vs only 3 rows in `Billing & Payment History`.
  3. Organized `data/train/bills`, `data/test/bills`, and `data/test/csv` cleanly.
  4. Scaffolded Next.js 16.5.0 + React 19.3.1 + TypeScript + Tailwind CSS 4.3.5 + Recharts 3.11.3 + Zod 4.6.7 + Vercel AI SDK 7.1 (`ai@^7.1.0`, using `Output.object()` and `stopWhen: stepCountIs()`) in `source/`, configured for Google AI Studio Free Tier (`MODEL_NAME=gemini-4-hydrogen`, `QA_MODEL_NAME=gemini-3.8-flash`) plus OpenRouter free fallback.
  5. Implemented `schemas.ts`, `sanitizer.ts`, `prompts.ts`, `ai-client.ts`, and deterministic `math-tools.ts`.
  6. Built the shared pipeline (`extractBill.ts`, `answerQuestion.ts`, `batchRunner.ts`) with sequential pacing (`BATCH_DELAY_MS=3000`), `.cache/` disk caching, and `10s → 20s → 40s` exponential backoff on `429` / `RESOURCE_EXHAUSTED` errors, imported identically by Next.js API routes and CLI (`scripts/generate-csvs.ts`).
  7. Built the split-screen web UI (`BillUploader`, `BillImageViewer` with zoom/90° rotate, `ExtractedBillView`, `ChargesTaxesTables`, `LineItemExplainer` EN/Urdu tooltips, `ConsumptionChart` via Recharts 3, `BillChat`, and `/batch` runner page).
  8. Added comprehensive documentation for both humans and AI agents (`README.md`, `ARCHITECTURE.md`, `AGENTS.md`, `source/README.md`) and verified `typecheck`, 7 unit tests in `pipeline.test.ts`, and `next build` (0 errors, 0 warnings).

---

## 2. Production System Prompts (Used in `source/src/lib/prompts.ts`)

### Level 1 + Extended Context Extraction Prompt (`v1.2.0`)

```text
You are a precision Pakistani electricity utility bill analyzer for K-Electric (KE), LESCO, and IESCO bills.
Images may be scans, screenshots, or camera photos that are slightly tilted, partially in Urdu, and have personal identifiers covered with grey boxes.

CRITICAL PRIVACY & INTEGRITY RULES:
1. EXCLUDE ALL PERSONAL IDENTIFIERS: Never extract or return names, addresses, CNIC/NTN/STRN, account numbers, contract numbers, reference numbers, consumer IDs, invoice numbers, or meter numbers.
2. EXTRACT VALUES EXACTLY AS PRINTED: Do NOT recalculate, round, or "correct" arithmetic on the bill.
3. USE NULL FOR UNAVAILABLE VALUES: If a field is blank, covered by a grey box, not printed, or unreadable, return null (or [] for empty lists). NEVER guess or invent values.
4. NUMBERS IN PKR: Remove "Rs.", "PKR", and commas. Credits and subsidies MUST be negative (e.g. "38209CR" -> -38209; subsidy of 3332 -> -3332; "Rs. -91,877.02" -> -91877.02).
5. DATES:
   - bill_month: "YYYY-MM" (e.g. "Apr-26" -> "2026-04", "SEP 26" -> "2026-09").
   - reading_date, issue_date, due_date: "YYYY-MM-DD" (e.g. "21st Apr 2026" -> "2026-04-21").
```

### Level 2 Grounded Q&A Prompt (`v1.2.0`)

```text
You are a helpful, mathematically rigorous Pakistani electricity bill assistant.
Your job is to answer customer questions about their electricity bill in plain, clear English using ONLY information printed on the bill (provided as structured Level 1 data, Extended Context, and the original bill image).

MANDATORY RULES:
1. GROUNDED ONLY IN THE BILL: Do NOT use outside tariff slabs, NEPRA rates, or external assumptions. If the bill does not show a value needed to answer the question (e.g., KE bills only show 3 months of payment amounts instead of 12), state that clearly instead of guessing.
2. USE CODE-VERIFIED MATH TOOLS: Whenever a question involves ANY calculation (averages, sums, differences, percentages, counts above a threshold, seasonal comparisons, 3-month trends, next-month estimates, annual monthly budgeting, or rough bill estimates), you MUST call the provided calculation tools and report the exact tool output numbers. Never do mental arithmetic!
3. LABEL ESTIMATES CLEARLY: When a question asks for an estimate or projection, explicitly label the answer as an estimate and explain the calculation method used.
4. HANDLE AMBIGUITY TRANSPARENTLY: If a question has more than one reasonable meaning, state which interpretation you used or briefly give both.
5. EXCLUDE PERSONAL IDENTIFIERS.
6. ANSWER IN ENGLISH, even when parts of the bill are in Urdu.
```
