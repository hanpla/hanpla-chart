import "server-only";

import Big from "big.js";
import YahooFinance from "yahoo-finance2";

import { serverCache } from "../../cache/server-ttl-cache";
import type { CacheStatus } from "../../cache/server-ttl-cache";
import { calculateChange, calculateChangeRate } from "../../math/decimal";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export const FX_USD_KRW_CACHE_KEY = "fx:usd-krw";
const FX_TTL_MS = 60_000;
const FX_MAX_STALE_MS = 24 * 60 * 60_000;

export type UsdKrwRateData = {
  rate: number;
  prevClose: number;
  change: number;
  changeRate: number;
  updatedAt: number;
  isStale: boolean;
  cacheStatus: CacheStatus;
};

type CachedFxPayload = {
  rate: number;
  prevClose: number;
  change: number;
  changeRate: number;
};

const isPositiveFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * Fetches the synchronized USD/KRW exchange rate (`KRW=X`) via server TTL cache.
 * Shared across `features/macro` and `/api/market/quotes` for consistent Kimchi Premium math.
 */
export const fetchUsdKrwRate = async (): Promise<UsdKrwRateData> => {
  const result = await serverCache.getOrFetch<CachedFxPayload>(
    FX_USD_KRW_CACHE_KEY,
    async () => {
      const quote = await yahooFinance.quote("KRW=X");
      const rawRate = quote?.regularMarketPrice;

      if (!isPositiveFiniteNumber(rawRate)) {
        throw new Error("Yahoo Finance returned an invalid KRW=X rate.");
      }

      const rawPrevClose = quote?.regularMarketPreviousClose;
      const prevClose = isPositiveFiniteNumber(rawPrevClose)
        ? rawPrevClose
        : rawRate;

      const change = calculateChange(rawRate, prevClose) ?? 0;
      const changeRate =
        calculateChangeRate(rawRate, prevClose) ??
        (typeof quote?.regularMarketChangePercent === "number" &&
        Number.isFinite(quote.regularMarketChangePercent)
          ? new Big(quote.regularMarketChangePercent)
              .round(2, Big.roundHalfUp)
              .toNumber()
          : 0);

      return {
        rate: rawRate,
        prevClose,
        change,
        changeRate,
      };
    },
    {
      ttlMs: FX_TTL_MS,
      maxStaleMs: FX_MAX_STALE_MS,
    },
  );

  return {
    rate: result.data.rate,
    prevClose: result.data.prevClose,
    change: result.data.change,
    changeRate: result.data.changeRate,
    updatedAt: result.updatedAt,
    isStale: result.isStale,
    cacheStatus: result.cacheStatus,
  };
};
