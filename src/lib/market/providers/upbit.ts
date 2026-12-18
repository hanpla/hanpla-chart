import "server-only";

import Big from "big.js";
import { z } from "zod";

import { serverCache } from "../../cache/server-ttl-cache";
import { calculateChange, calculateChangeRate } from "../../math/decimal";
import { CRYPTO_SEED_NAMES } from "../constants";
import {
  ASSET_CLASS,
  CANDLE_INTERVAL,
  CURRENCY,
  MARKET_SESSION,
  toCanonicalSymbol,
} from "../schema";
import type { CandleInterval, CandlePoint, UnifiedQuote } from "../schema";

const UPBIT_API_BASE = "https://api.upbit.com/v1";
const REQUEST_TIMEOUT_MS = 8_000;
const MARKETS_TTL_MS = 5 * 60_000;
const TOP_QUOTES_TTL_MS = 15_000;
const SINGLE_QUOTE_TTL_MS = 10_000;
const CANDLES_TTL_MS = 30_000;
const TICKER_BATCH_SIZE = 80;

const upbitMarketSchema = z.object({
  market: z.string(),
  korean_name: z.string(),
  english_name: z.string(),
});

const upbitMarketsResponseSchema = z.array(upbitMarketSchema);

const upbitTickerSchema = z.object({
  market: z.string(),
  trade_price: z.number(),
  prev_closing_price: z.number(),
  signed_change_price: z.number(),
  signed_change_rate: z.number(),
  acc_trade_volume_24h: z.number(),
  acc_trade_price_24h: z.number(),
  high_price: z.number(),
  low_price: z.number(),
  timestamp: z.number(),
});

const upbitTickersResponseSchema = z.array(upbitTickerSchema);

const upbitCandleSchema = z.object({
  candle_date_time_utc: z.string(),
  opening_price: z.number(),
  high_price: z.number(),
  low_price: z.number(),
  trade_price: z.number(),
  candle_acc_trade_volume: z.number(),
});

const upbitCandlesResponseSchema = z.array(upbitCandleSchema);

export type UpbitKrwMarket = {
  market: string;
  code: string;
  koreanName: string;
  englishName: string;
};

type UpbitTicker = z.infer<typeof upbitTickerSchema>;

const fetchUpbitJson = async <T>(
  path: string,
  schema: z.ZodType<T>,
): Promise<T> => {
  const url = `${UPBIT_API_BASE}${path}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Upbit API error (${response.status}): ${url}`);
  }

  const raw: unknown = await response.json();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Upbit API schema mismatch for ${url}: ${parsed.error.issues[0]?.message ?? "invalid payload"}`,
    );
  }

  return parsed.data;
};

const toUnifiedCryptoQuote = (
  ticker: UpbitTicker,
  marketInfo?: UpbitKrwMarket,
): UnifiedQuote => {
  const code = ticker.market.startsWith("KRW-")
    ? ticker.market.slice(4)
    : ticker.market;
  const seed = CRYPTO_SEED_NAMES[code];

  const change =
    calculateChange(ticker.trade_price, ticker.prev_closing_price) ??
    ticker.signed_change_price;
  const changeRate =
    calculateChangeRate(ticker.trade_price, ticker.prev_closing_price) ??
    new Big(ticker.signed_change_rate)
      .times(100)
      .round(2, Big.roundHalfUp)
      .toNumber();

  return {
    symbol: toCanonicalSymbol(ASSET_CLASS.CRYPTO, code),
    code,
    name: marketInfo?.koreanName ?? seed?.name ?? code,
    englishName: marketInfo?.englishName ?? seed?.englishName ?? code,
    assetClass: ASSET_CLASS.CRYPTO,
    currency: CURRENCY.KRW,
    price: ticker.trade_price,
    prevClose: ticker.prev_closing_price,
    change,
    changeRate,
    volume: ticker.acc_trade_volume_24h,
    turnover: ticker.acc_trade_price_24h,
    high: ticker.high_price,
    low: ticker.low_price,
    marketSession: MARKET_SESSION.ALWAYS,
    updatedAt: ticker.timestamp,
  };
};

const resolveUpbitCandlePath = (interval: CandleInterval): string => {
  switch (interval) {
    case CANDLE_INTERVAL.M1:
      return "/candles/minutes/1";
    case CANDLE_INTERVAL.M5:
      return "/candles/minutes/5";
    case CANDLE_INTERVAL.M15:
      return "/candles/minutes/15";
    case CANDLE_INTERVAL.H1:
      return "/candles/minutes/60";
    case CANDLE_INTERVAL.H4:
      return "/candles/minutes/240";
    case CANDLE_INTERVAL.D1:
      return "/candles/days";
    case CANDLE_INTERVAL.W1:
      return "/candles/weeks";
    case CANDLE_INTERVAL.MO1:
      return "/candles/months";
  }
};

/**
 * Fetches all Upbit KRW market pairs with Korean and English names (5m TTL).
 */
export const fetchUpbitKrwMarkets = async () => {
  const result = await serverCache.getOrFetch(
    "upbit:krw-markets",
    async (): Promise<UpbitKrwMarket[]> => {
      const markets = await fetchUpbitJson(
        "/market/all?is_details=false",
        upbitMarketsResponseSchema,
      );

      return markets
        .filter((item) => item.market.startsWith("KRW-"))
        .map((item) => ({
          market: item.market,
          code: item.market.slice(4),
          koreanName: item.korean_name,
          englishName: item.english_name,
        }));
    },
    { ttlMs: MARKETS_TTL_MS },
  );

  return {
    data: result.data,
    isStale: result.isStale,
    updatedAt: result.updatedAt,
  };
};

/**
 * Fetches top Upbit KRW quotes sorted by 24h trading turnover descending (15s TTL).
 */
export const fetchUpbitTopQuotes = async (limit = 40) => {
  const safeLimit = Math.max(1, Math.min(limit, 200));

  const result = await serverCache.getOrFetch(
    `upbit:top-quotes:${safeLimit}`,
    async (): Promise<UnifiedQuote[]> => {
      const { data: krwMarkets } = await fetchUpbitKrwMarkets();
      if (krwMarkets.length === 0) {
        return [];
      }

      const marketMap = new Map(krwMarkets.map((m) => [m.market, m]));
      const chunks: string[][] = [];
      for (let i = 0; i < krwMarkets.length; i += TICKER_BATCH_SIZE) {
        chunks.push(
          krwMarkets.slice(i, i + TICKER_BATCH_SIZE).map((m) => m.market),
        );
      }

      const batchResults = await Promise.all(
        chunks.map((chunk) =>
          fetchUpbitJson(
            `/ticker?markets=${encodeURIComponent(chunk.join(","))}`,
            upbitTickersResponseSchema,
          ),
        ),
      );

      return batchResults
        .flat()
        .map((ticker) =>
          toUnifiedCryptoQuote(ticker, marketMap.get(ticker.market)),
        )
        .sort((a, b) => b.turnover - a.turnover)
        .slice(0, safeLimit);
    },
    { ttlMs: TOP_QUOTES_TTL_MS },
  );

  return {
    data: result.data,
    isStale: result.isStale,
    updatedAt: result.updatedAt,
  };
};

/**
 * Fetches a single Upbit KRW quote by coin code (e.g. `BTC`) with 10s TTL.
 */
export const fetchUpbitSingleQuote = async (code: string) => {
  const normalizedCode = code.trim().toUpperCase();
  const market = `KRW-${normalizedCode}`;

  const result = await serverCache.getOrFetch(
    `upbit:single-quote:${normalizedCode}`,
    async (): Promise<UnifiedQuote> => {
      const [{ data: krwMarkets }, tickers] = await Promise.all([
        fetchUpbitKrwMarkets(),
        fetchUpbitJson(
          `/ticker?markets=${encodeURIComponent(market)}`,
          upbitTickersResponseSchema,
        ),
      ]);

      const ticker = tickers[0];
      if (!ticker) {
        throw new Error(`Upbit ticker not found for ${market}`);
      }

      const marketInfo = krwMarkets.find((item) => item.market === market);
      return toUnifiedCryptoQuote(ticker, marketInfo);
    },
    { ttlMs: SINGLE_QUOTE_TTL_MS },
  );

  return {
    data: result.data,
    isStale: result.isStale,
    updatedAt: result.updatedAt,
  };
};

/**
 * Fetches Upbit OHLCV candles sorted strictly ascending by Unix seconds (30s TTL).
 */
export const fetchUpbitCandles = async (
  code: string,
  interval: CandleInterval,
  limit = 200,
  toSeconds?: number,
) => {
  const normalizedCode = code.trim().toUpperCase();
  const safeLimit = Math.max(1, Math.min(limit, 200));
  const market = `KRW-${normalizedCode}`;
  const path = resolveUpbitCandlePath(interval);
  const cacheKey = `upbit:candles:${normalizedCode}:${interval}:${safeLimit}:${toSeconds ?? "latest"}`;

  const result = await serverCache.getOrFetch(
    cacheKey,
    async (): Promise<CandlePoint[]> => {
      const params = new URLSearchParams({
        market,
        count: String(safeLimit),
      });

      if (toSeconds !== undefined && Number.isFinite(toSeconds)) {
        const toIso = new Date(toSeconds * 1000)
          .toISOString()
          .replace(/\.\d{3}Z$/, "Z");
        params.set("to", toIso);
      }

      const rawCandles = await fetchUpbitJson(
        `${path}?${params.toString()}`,
        upbitCandlesResponseSchema,
      );

      const byTime = new Map<number, CandlePoint>();
      for (const candle of rawCandles) {
        const isoUtc = candle.candle_date_time_utc.endsWith("Z")
          ? candle.candle_date_time_utc
          : `${candle.candle_date_time_utc}Z`;
        const ms = Date.parse(isoUtc);
        if (!Number.isFinite(ms)) {
          continue;
        }
        const time = Math.floor(ms / 1000);
        if (toSeconds !== undefined && time >= toSeconds) {
          continue;
        }

        byTime.set(time, {
          time,
          open: candle.opening_price,
          high: candle.high_price,
          low: candle.low_price,
          close: candle.trade_price,
          volume: candle.candle_acc_trade_volume,
        });
      }

      return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
    },
    { ttlMs: CANDLES_TTL_MS },
  );

  return {
    data: result.data,
    isStale: result.isStale,
    updatedAt: result.updatedAt,
  };
};
