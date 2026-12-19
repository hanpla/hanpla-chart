import { z } from "zod";

export const ASSET_CLASS = {
  CRYPTO: "crypto",
  US_STOCK: "us_stock",
  KR_STOCK: "kr_stock",
} as const;

export const assetClassSchema = z.enum([
  ASSET_CLASS.CRYPTO,
  ASSET_CLASS.US_STOCK,
  ASSET_CLASS.KR_STOCK,
]);

export type AssetClass = z.infer<typeof assetClassSchema>;

export const CURRENCY = {
  KRW: "KRW",
  USD: "USD",
} as const;

export const currencySchema = z.enum([CURRENCY.KRW, CURRENCY.USD]);

export type Currency = z.infer<typeof currencySchema>;

export const MARKET_SESSION = {
  OPEN: "open",
  PRE: "pre",
  POST: "post",
  CLOSED: "closed",
  ALWAYS: "always",
} as const;

export const marketSessionSchema = z.enum([
  MARKET_SESSION.OPEN,
  MARKET_SESSION.PRE,
  MARKET_SESSION.POST,
  MARKET_SESSION.CLOSED,
  MARKET_SESSION.ALWAYS,
]);

export type MarketSession = z.infer<typeof marketSessionSchema>;

export const CANDLE_INTERVAL = {
  M1: "1m",
  M5: "5m",
  M15: "15m",
  H1: "1h",
  H4: "4h",
  D1: "1D",
  W1: "1W",
  MO1: "1M",
} as const;

export const candleIntervalSchema = z.enum([
  CANDLE_INTERVAL.M1,
  CANDLE_INTERVAL.M5,
  CANDLE_INTERVAL.M15,
  CANDLE_INTERVAL.H1,
  CANDLE_INTERVAL.H4,
  CANDLE_INTERVAL.D1,
  CANDLE_INTERVAL.W1,
  CANDLE_INTERVAL.MO1,
]);

export type CandleInterval = z.infer<typeof candleIntervalSchema>;

export const unifiedQuoteSchema = z.object({
  symbol: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  assetClass: assetClassSchema,
  currency: currencySchema,
  price: z.number(),
  prevClose: z.number(),
  change: z.number(),
  changeRate: z.number(),
  volume: z.number(),
  turnover: z.number(),
  marketCap: z.number().optional(),
  high: z.number(),
  low: z.number(),
  marketSession: marketSessionSchema,
  binanceUsdtPrice: z.number().optional(),
  kimchiPremium: z.number().optional(),
  updatedAt: z.number(),
  isStale: z.boolean().optional(),
});

export type UnifiedQuote = z.infer<typeof unifiedQuoteSchema>;

export const candlePointSchema = z.object({
  time: z.number(),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number(),
});

export type CandlePoint = z.infer<typeof candlePointSchema>;

export const periodReturnsSchema = z.object({
  w1: z.number().nullable(),
  m1: z.number().nullable(),
  m3: z.number().nullable(),
  ytd: z.number().nullable(),
  y1: z.number().nullable(),
});

export type PeriodReturns = z.infer<typeof periodReturnsSchema>;

export const assetSummarySchema = z.object({
  quote: unifiedQuoteSchema,
  marketCap: z.number().optional(),
  fiftyTwoWeekHigh: z.number().optional(),
  fiftyTwoWeekLow: z.number().optional(),
  openPrice: z.number().optional(),
  trailingPE: z.number().optional(),
  dividendYield: z.number().optional(),
  exchangeName: z.string().optional(),
  timezone: z.string().optional(),
  periodReturns: periodReturnsSchema.optional(),
});

export type AssetSummary = z.infer<typeof assetSummarySchema>;

export const searchResultItemSchema = z.object({
  symbol: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  assetClass: assetClassSchema,
  currency: currencySchema,
  exchange: z.string().optional(),
  yahooSymbol: z.string().optional(),
});

export type SearchResultItem = z.infer<typeof searchResultItemSchema>;

export type ParsedCanonicalSymbol =
  | {
      symbol: string;
      assetClass: typeof ASSET_CLASS.CRYPTO;
      code: string;
    }
  | {
      symbol: string;
      assetClass: typeof ASSET_CLASS.US_STOCK;
      code: string;
    }
  | {
      symbol: string;
      assetClass: typeof ASSET_CLASS.KR_STOCK;
      code: string;
    };

const CRYPTO_CODE_PATTERN = /^[A-Z0-9]{1,20}$/;
const US_CODE_PATTERN = /^[A-Z0-9]{1,10}([.-][A-Z0-9]{1,4})?$/;
const KR_CODE_PATTERN = /^\d{6}$/;

/**
 * Builds a canonical asset symbol (`CRYPTO-BTC`, `US-NVDA`, `KR-005930`).
 */
export const toCanonicalSymbol = (
  assetClass: AssetClass,
  code: string,
): string => {
  const normalizedCode = code.trim().toUpperCase();

  switch (assetClass) {
    case ASSET_CLASS.CRYPTO:
      return `CRYPTO-${normalizedCode}`;
    case ASSET_CLASS.US_STOCK:
      return `US-${normalizedCode}`;
    case ASSET_CLASS.KR_STOCK:
      return `KR-${normalizedCode}`;
  }
};

/**
 * Parses and validates a canonical symbol string (`CRYPTO-XXX`, `US-XXX`, `KR-XXXXXX`).
 */
export const parseCanonicalSymbol = (
  symbol: string,
): ParsedCanonicalSymbol | null => {
  const normalized = symbol.trim().toUpperCase();

  if (normalized.startsWith("CRYPTO-")) {
    const code = normalized.slice("CRYPTO-".length);
    if (!CRYPTO_CODE_PATTERN.test(code)) {
      return null;
    }
    return {
      symbol: `CRYPTO-${code}`,
      assetClass: ASSET_CLASS.CRYPTO,
      code,
    };
  }

  if (normalized.startsWith("US-")) {
    const code = normalized.slice("US-".length);
    if (!US_CODE_PATTERN.test(code)) {
      return null;
    }
    return {
      symbol: `US-${code}`,
      assetClass: ASSET_CLASS.US_STOCK,
      code,
    };
  }

  if (normalized.startsWith("KR-")) {
    const code = normalized.slice("KR-".length);
    if (!KR_CODE_PATTERN.test(code)) {
      return null;
    }
    return {
      symbol: `KR-${code}`,
      assetClass: ASSET_CLASS.KR_STOCK,
      code,
    };
  }

  return null;
};
