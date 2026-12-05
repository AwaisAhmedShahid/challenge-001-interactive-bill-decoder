# Utility Bill Decoder — `source/` Application & CLI

An AI-powered Pakistani electricity bill decoder for **K-Electric (`KE`)**, **LESCO**, and **IESCO** bills (`.png` / `.jpg` / `.webp` scans, screenshots, or tilted photos with Urdu notes and grey-box PII redactions).

> **Live Deployment (Vercel):** [https://utility-bill-decoder-nine.vercel.app](https://utility-bill-decoder-nine.vercel.app)

For deep technical architecture and AI agent handoff rules, see root [README.md](../README.md), [ARCHITECTURE.md](../ARCHITECTURE.md), and [AGENTS.md](../AGENTS.md).

---

## Runtime & Dependencies

- **Runtime:** Node.js `v22.21.1` (exact local `node -v`) + npm `11.6.4`
- **Framework:** Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, TypeScript `5.8.3` (`strict: true`), Tailwind CSS `4.3.5`
- **AI SDK & Providers:** Vercel AI SDK `7.1` (`ai@^7.1.0`), `@ai-sdk/google@^4.0.132`, `@ai-sdk/openai@^4.0.129`, `@ai-sdk/anthropic@^4.0.114`, `@ai-sdk/azure@^4.0.137`
- **Validation & CSV:** `zod@^4.6.7`, `csv-parse@^5.6.0`, `csv-stringify@^6.6.0`
- **Charts, Icons & Tooling:** `recharts@^3.11.3`, `lucide-react@^0.511.0`, `clsx@^2.1.1`, `tailwind-merge@^3.3.0`, `class-variance-authority@^0.7.1`, `tsx@^4.19.4`, `dotenv@^16.4.7`
- Exact locked versions are recorded in [package.json](./package.json) and [package-lock.json](./package-lock.json).

---

## Setup

1. Copy `.env.example` to `.env` inside `source/` and add your API key:

```powershell
Copy-Item .env.example .env
```

Add API keys in `.env` for any providers you want to select in the UI:

```env
MODEL_PROVIDER=google
GEMINI_API_KEY=your-google-ai-studio-key
OPENROUTER_API_KEY=your-openrouter-key
AZURE_OPENAI_API_KEY=your-azure-openai-key
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com
OPENAI_API_KEY=your-openai-key
ANTHROPIC_API_KEY=your-anthropic-key
```

2. Install dependencies:

```powershell
npm install
```

---

## Exact Commands

### Start the App

Development server:

```powershell
npm run dev
```

Production build & start:

```powershell
npm run build
npm run start
```

- **Bill Decoder UI:** `http://localhost:3000`
- **Batch CSV Runner UI:** `http://localhost:3000/batch`

### Generate `output/level1.csv` and `output/level2.csv`

```powershell
npm run generate:csvs
```

To bypass the local `.cache/` directory:

```powershell
npm run generate:csvs -- --no-cache
```

### Build Clean Submission ZIP

```powershell
npm run package:submission
```

Validates `../output/level1.csv` and `../output/level2.csv` and writes `../your-submission.zip` with `output/`, `source/` (excluding `node_modules`, `.next`, `.env`, `.cache`), and `demo/`. Use `npm run package:submission -- --github` if sharing a public GitHub repo.

### Verification Commands

```powershell
npm run typecheck
npm run test:unit
npm run build
```

---

## AI Usage Disclosure

- **Models & APIs used by the solution at runtime:**
  - Configurable multimodal LLM via Vercel AI SDK 7.1 (`ai`, using `Output.object()` and `stopWhen: stepCountIs()`), strictly restricted to the challenge's allowed model list:
    - **Google Gemini (`@ai-sdk/google`):** `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash`, `gemini-3.1-flash-lite`
    - **Anthropic (`@ai-sdk/anthropic`):** `claude-haiku-4-5`
    - **OpenAI (`@ai-sdk/openai`) / Azure OpenAI (`@ai-sdk/azure`):** `gpt-4.1-mini`, `gpt-5-mini`
    - **OpenRouter (`openrouter`):** `google/gemini-3.5-flash`, `google/gemini-3.5-flash-lite`, `openai/gpt-4.1-mini`, `openai/gpt-5-mini`, `anthropic/claude-haiku-4.5`
  - Prohibited ready-made invoice/receipt services (Azure prebuilt-invoice, AWS Textract AnalyzeExpense, Mindee): **none**.
  - External OCR APIs: **none**.
- **AI coding tools used to write the code:**
  - Antigravity coding agent (see [prompts-and-log.md](../trajectory/prompts-and-log.md)).

---

## Key Design Decisions & Known Limitations

1. **Single Shared Pipeline (`src/lib/pipeline/`):** Both Next.js API routes (`/api/extract`, `/api/ask`, `/api/batch`) and `scripts/generate-csvs.ts` import `extractBillFromBuffer`, `answerBillQuestion`, and `runBatchPipeline` directly with zero duplicated logic.
2. **Strict Level 1 + Extended Context Separation:** Keeps the 18 strict Level 1 keys isolated from Level 2 enrichment (`usage_history`, `fpa_details`, Urdu notes, ToU meter registers).
3. **Code-Verified Math Tools:** Level 2 Q&A delegates averages, sums, percentages, seasonal comparisons, payment checks, and estimates to deterministic TypeScript tools in `src/lib/math-tools.ts`.
4. **Free-Tier Batch Resilience:** Sequential 1-at-a-time pacing (`BATCH_DELAY_MS=3000`), resumable `.cache/` disk caching, and `10s → 20s → 40s` exponential backoff on `429` responses.
5. **Known Limitations:** K-Electric bills only print 3 months of payment records (unlike 12 months on IESCO/LESCO); very blurry scans of 12-month history tables may cause OCR ambiguity; next-month units and rough bill estimates are labeled as estimates because tariffs are slab-based.
