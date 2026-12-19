import { z } from "zod";

import {
  assetClassSchema,
  currencySchema,
  parseCanonicalSymbol,
} from "@/lib/market/schema";

export const COMPARE_RANGE = {
  W1: "1W",
  M1: "1M",
  M3: "3M",
  M6: "6M",
  YTD: "YTD",
  Y1: "1Y",
} as const;

export const compareRangeSchema = z.enum([
  COMPARE_RANGE.W1,
  COMPARE_RANGE.M1,
  COMPARE_RANGE.M3,
  COMPARE_RANGE.M6,
  COMPARE_RANGE.YTD,
  COMPARE_RANGE.Y1,
]);

export type CompareRange = z.infer<typeof compareRangeSchema>;

export const DEFAULT_COMPARE_RANGE: CompareRange = COMPARE_RANGE.M3;

export const comparePointSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnPercent: z.number(),
  price: z.number(),
  isCarryForward: z.boolean(),
});

export type ComparePoint = z.infer<typeof comparePointSchema>;

export const compareSeriesSchema = z.object({
  symbol: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  assetClass: assetClassSchema,
  currency: currencySchema,
  baseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  basePrice: z.number(),
  latestPrice: z.number(),
  periodReturn: z.number(),
  maxReturn: z.number(),
  maxDrawdown: z.number(),
  points: z.array(comparePointSchema),
  isStale: z.boolean(),
});

export type CompareSeries = z.infer<typeof compareSeriesSchema>;

export const compareFailedSymbolSchema = z.object({
  symbol: z.string().min(1),
  reason: z.string().min(1),
});

export type CompareFailedSymbol = z.infer<typeof compareFailedSymbolSchema>;

export const compareResponseSchema = z.object({
  range: compareRangeSchema,
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  series: z.array(compareSeriesSchema),
  failedSymbols: z.array(compareFailedSymbolSchema),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

export type CompareResponse = z.infer<typeof compareResponseSchema>;

/**
 * Parses and deduplicates a comma-separated canonical symbols string.
 * Silently skips malformed entries for resilient UI/SSR hydration.
 */
export const parseSymbolsParam = (
  raw: string | null | undefined,
  maxCount = 5,
): string[] => {
  if (!raw) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const token of raw.split(",")) {
    const parsed = parseCanonicalSymbol(token);
    if (!parsed || seen.has(parsed.symbol)) {
      continue;
    }
    seen.add(parsed.symbol);
    result.push(parsed.symbol);
    if (result.length >= maxCount) {
      break;
    }
  }

  return result;
};

/**
 * Parses a range query string, falling back to `DEFAULT_COMPARE_RANGE`.
 */
export const parseRangeParam = (
  raw: string | null | undefined,
): CompareRange => {
  if (!raw) {
    return DEFAULT_COMPARE_RANGE;
  }
  const normalized = raw.trim().toUpperCase();
  const parsed = compareRangeSchema.safeParse(normalized);
  return parsed.success ? parsed.data : DEFAULT_COMPARE_RANGE;
};
