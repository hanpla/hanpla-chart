import "server-only";

import { z } from "zod";

import type { CacheStatus } from "../../cache/server-ttl-cache";
import {
  CRYPTO_CANDLE_INTERVALS,
  STOCK_CANDLE_INTERVALS,
} from "../constants";
import { fetchUpbitCandles, fetchUpbitKrwMarkets } from "../providers/upbit";
import { defaultStockProvider } from "../providers/yahoo";
import {
  ASSET_CLASS,
  CANDLE_INTERVAL,
  candleIntervalSchema,
  parseCanonicalSymbol,
} from "../schema";
import type { AssetClass, CandleInterval, CandlePoint } from "../schema";

export type AssetCandlesPayload = {
  symbol: string;
  interval: CandleInterval;
  candles: CandlePoint[];
  isStale: boolean;
  updatedAt: number;
};

export type FetchAssetCandlesResult =
  | {
      ok: true;
      payload: AssetCandlesPayload;
      cacheHeader: CacheStatus;
    }
  | {
      ok: false;
      errorCode: "INVALID_PARAMS" | "NOT_FOUND" | "UPSTREAM_ERROR";
      message: string;
    };

export const candleQueryParamsSchema = z.object({
  interval: candleIntervalSchema.default(CANDLE_INTERVAL.D1),
  limit: z.coerce.number().int().min(10).max(200).default(200),
  to: z.coerce.number().int().positive().optional(),
});

const isIntervalAllowedForAssetClass = (
  assetClass: AssetClass,
  interval: CandleInterval,
): boolean => {
  if (assetClass === ASSET_CLASS.CRYPTO) {
    return CRYPTO_CANDLE_INTERVALS.includes(interval);
  }
  return STOCK_CANDLE_INTERVALS.includes(interval);
};

const isNotFoundError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  const lower = error.message.toLowerCase();
  return (
    lower.includes("not found") ||
    lower.includes("(404)") ||
    lower.includes("(400)") ||
    lower.includes("unable to resolve yahoo symbol")
  );
};

/**
 * Validates candle query parameters and fetches normalized OHLCV bars for crypto or stocks.
 */
export const fetchAssetCandles = async (
  rawSymbol: string,
  rawQuery: {
    interval?: string | null;
    limit?: string | null;
    to?: string | null;
  },
): Promise<FetchAssetCandlesResult> => {
  const parsedSymbol = parseCanonicalSymbol(rawSymbol);
  if (!parsedSymbol) {
    return {
      ok: false,
      errorCode: "INVALID_PARAMS",
      message: `Invalid canonical symbol: ${rawSymbol}`,
    };
  }

  const normalizedQueryInput: Record<string, string> = {};
  if (rawQuery.interval !== null && rawQuery.interval !== undefined) {
    normalizedQueryInput.interval = rawQuery.interval;
  }
  if (rawQuery.limit !== null && rawQuery.limit !== undefined) {
    normalizedQueryInput.limit = rawQuery.limit;
  }
  if (rawQuery.to !== null && rawQuery.to !== undefined) {
    normalizedQueryInput.to = rawQuery.to;
  }

  const parsedQuery = candleQueryParamsSchema.safeParse(normalizedQueryInput);
  if (!parsedQuery.success) {
    return {
      ok: false,
      errorCode: "INVALID_PARAMS",
      message:
        parsedQuery.error.issues[0]?.message ??
        "Invalid candle query parameters.",
    };
  }

  const { interval, limit, to } = parsedQuery.data;

  if (!isIntervalAllowedForAssetClass(parsedSymbol.assetClass, interval)) {
    return {
      ok: false,
      errorCode: "INVALID_PARAMS",
      message: `Interval "${interval}" is not supported for ${parsedSymbol.assetClass}.`,
    };
  }

  const requestStartedAt = Date.now();

  try {
    const response =
      parsedSymbol.assetClass === ASSET_CLASS.CRYPTO
        ? await fetchUpbitCandles(parsedSymbol.code, interval, limit, to)
        : await defaultStockProvider.getCandles(
            parsedSymbol.symbol,
            interval,
            limit,
            to,
          );

    const cacheHeader: CacheStatus = response.isStale
      ? "STALE"
      : response.updatedAt < requestStartedAt
        ? "HIT"
        : "MISS";

    return {
      ok: true,
      payload: {
        symbol: parsedSymbol.symbol,
        interval,
        candles: response.data,
        isStale: response.isStale,
        updatedAt: response.updatedAt,
      },
      cacheHeader,
    };
  } catch (error: unknown) {
    if (parsedSymbol.assetClass === ASSET_CLASS.CRYPTO) {
      let isMissingMarket = isNotFoundError(error);
      if (!isMissingMarket) {
        try {
          const markets = await fetchUpbitKrwMarkets();
          isMissingMarket = !markets.data.some(
            (market) => market.code === parsedSymbol.code,
          );
        } catch (marketError: unknown) {
          console.warn(
            "[asset-candles] Failed to verify Upbit market existence:",
            marketError,
          );
        }
      }
      if (isMissingMarket) {
        return {
          ok: false,
          errorCode: "NOT_FOUND",
          message: `Asset not found: ${parsedSymbol.symbol}`,
        };
      }
    } else if (isNotFoundError(error)) {
      return {
        ok: false,
        errorCode: "NOT_FOUND",
        message: `Asset not found: ${parsedSymbol.symbol}`,
      };
    }

    console.warn(
      `[asset-candles] Candle fetch failed for ${parsedSymbol.symbol} (${interval}):`,
      error,
    );
    return {
      ok: false,
      errorCode: "UPSTREAM_ERROR",
      message: `Failed to fetch candles for ${parsedSymbol.symbol}`,
    };
  }
};
