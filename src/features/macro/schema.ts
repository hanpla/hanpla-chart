import { z } from "zod";

export const MACRO_INDICATOR_ID = {
  USD_KRW: "usd_krw",
  NASDAQ: "nasdaq",
  SP500: "sp500",
  KOSPI: "kospi",
  BTC_DOMINANCE: "btc_dominance",
  FEAR_GREED: "fear_greed",
} as const;

export const macroIndicatorIdSchema = z.enum([
  MACRO_INDICATOR_ID.USD_KRW,
  MACRO_INDICATOR_ID.NASDAQ,
  MACRO_INDICATOR_ID.SP500,
  MACRO_INDICATOR_ID.KOSPI,
  MACRO_INDICATOR_ID.BTC_DOMINANCE,
  MACRO_INDICATOR_ID.FEAR_GREED,
]);

export type MacroIndicatorId = z.infer<typeof macroIndicatorIdSchema>;

export const macroIndicatorSchema = z.object({
  id: macroIndicatorIdSchema,
  label: z.string().min(1),
  value: z.number().finite().nullable(),
  displayValue: z.string().min(1),
  changeRate: z.number().finite().nullable(),
  subLabel: z.string().nullable(),
  isStale: z.boolean(),
  isUnavailable: z.boolean(),
  updatedAt: z.number().finite().nullable(),
});

export type MacroIndicator = z.infer<typeof macroIndicatorSchema>;

export const macroSnapshotSchema = z.object({
  indicators: z.array(macroIndicatorSchema),
  usdKrwRate: z.number().finite().nullable(),
  updatedAt: z.number().finite(),
  hasStaleData: z.boolean(),
});

export type MacroSnapshot = z.infer<typeof macroSnapshotSchema>;
