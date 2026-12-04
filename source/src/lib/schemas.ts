import { z } from "zod";

export const ProviderEnum = z.enum(["KE", "LESCO", "IESCO"]);
export type Provider = z.infer<typeof ProviderEnum>;

export const ChargeTypeEnum = z.enum([
  "energy",
  "fixed",
  "fpa",
  "quarterly_adjustment",
  "surcharge",
  "meter_rent",
  "subsidy",
  "other",
]);
export type ChargeType = z.infer<typeof ChargeTypeEnum>;

export const TaxTypeEnum = z.enum([
  "gst",
  "electricity_duty",
  "income_tax",
  "municipal_tax",
  "other_tax",
]);
export type TaxType = z.infer<typeof TaxTypeEnum>;

export const ChargeItemSchema = z.object({
  type: ChargeTypeEnum,
  amount: z.number(),
});
export type ChargeItem = z.infer<typeof ChargeItemSchema>;

export const TaxItemSchema = z.object({
  type: TaxTypeEnum,
  amount: z.number(),
});
export type TaxItem = z.infer<typeof TaxItemSchema>;

/**
 * Strict Level 1 JSON schema matching Section 5.1 of the Participant Guide.
 * Every key is always present (nullable where unavailable, [] for empty arrays).
 */
export const Level1BillSchema = z.object({
  provider: ProviderEnum.nullable(),
  tariff: z.string().nullable(),
  sanctioned_load_kw: z.number().nullable(),
  bill_month: z.string().nullable(),
  reading_date: z.string().nullable(),
  issue_date: z.string().nullable(),
  due_date: z.string().nullable(),
  previous_reading: z.number().nullable(),
  current_reading: z.number().nullable(),
  units_consumed: z.number().nullable(),
  charges: z.array(ChargeItemSchema),
  total_charges: z.number().nullable(),
  taxes: z.array(TaxItemSchema),
  total_taxes: z.number().nullable(),
  current_bill: z.number().nullable(),
  arrears: z.number().nullable(),
  payable_within_due_date: z.number().nullable(),
  payable_after_due_date: z.number().nullable(),
});
export type Level1Bill = z.infer<typeof Level1BillSchema>;

export const MeterReadingRowSchema = z.object({
  label: z.string(),
  previous: z.number().nullable(),
  current: z.number().nullable(),
  units: z.number().nullable(),
  mdi: z.number().nullable(),
});

export const DetailedChargeLineSchema = z.object({
  label: z.string(),
  type: ChargeTypeEnum,
  units: z.number().nullable(),
  rate: z.number().nullable(),
  amount: z.number(),
});

export const DetailedTaxLineSchema = z.object({
  label: z.string(),
  type: TaxTypeEnum,
  amount: z.number(),
});

export const UsageHistoryEntrySchema = z.object({
  month: z.string(),
  year_month: z.string().nullable(),
  status: z.string().nullable(),
  units: z.number().nullable(),
  bill_amount: z.number().nullable(),
  payment_amount: z.number().nullable(),
  is_current_month: z.boolean(),
});
export type UsageHistoryEntry = z.infer<typeof UsageHistoryEntrySchema>;

export const BillingPaymentHistoryEntrySchema = z.object({
  month_label: z.string(),
  billed_amount: z.number().nullable(),
  pay_date: z.string().nullable(),
  payment_amount: z.number().nullable(),
});

export const LatePaymentSlabSchema = z.object({
  label: z.string(),
  valid_range: z.string().nullable(),
  surcharge_amount: z.number().nullable(),
  total_payable: z.number().nullable(),
});

export const DocumentCheckSchema = z.object({
  is_pakistani_electricity_bill: z.boolean(),
  rejection_reason: z.string().nullable(),
});

export const ExtendedContextSchema = z.object({
  document_check: DocumentCheckSchema,
  connection_type: z.enum(["standard", "net_metering", "unknown"]),
  net_metering_indicators: z.array(z.string()),
  net_metering_benefit: z.number().nullable(),
  meter_readings_breakdown: z.array(MeterReadingRowSchema),
  charge_lines_detailed: z.array(DetailedChargeLineSchema),
  tax_lines_detailed: z.array(DetailedTaxLineSchema),
  fpa_details: z.object({
    amount: z.number().nullable(),
    month_label: z.string().nullable(),
    units: z.number().nullable(),
    rate: z.number().nullable(),
    source_note: z.string().nullable(),
  }),
  late_payment_surcharges: z.array(LatePaymentSlabSchema),
  not_to_be_paid: z.boolean(),
  usage_history: z.array(UsageHistoryEntrySchema),
  billing_payment_history: z.array(BillingPaymentHistoryEntrySchema),
  payment_history_months_shown: z.number(),
  deferred_amount: z.number().nullable(),
  outstanding_installments: z.number().nullable(),
  urdu_notes_translated: z.array(z.string()),
  energy_vs_tax_split: z.object({
    energy_percent: z.number().nullable(),
    tax_percent: z.number().nullable(),
  }),
});
export type ExtendedContext = z.infer<typeof ExtendedContextSchema>;

export const ExtractedBillSchema = z.object({
  level1: Level1BillSchema,
  extended: ExtendedContextSchema,
});
export type ExtractedBill = z.infer<typeof ExtractedBillSchema>;

/**
 * Tolerant bill schema for /api/ask so bills extracted before document_check
 * was added (or from cached sessions) still validate cleanly.
 */
export const AskBillSchema = z.object({
  level1: Level1BillSchema,
  extended: ExtendedContextSchema.extend({
    document_check: DocumentCheckSchema.optional(),
  }),
});
