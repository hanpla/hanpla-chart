import "server-only";

import type { CacheStatus } from "../../cache/server-ttl-cache";
import { calculateKimchiPremium } from "../../math/decimal";
import { KR_STOCK_UNIVERSE, US_STOCK_UNIVERSE } from "../constants";
import { fetchBinanceUsdtPrices } from "../providers/binance";
import { fetchUsdKrwRate } from "../providers/fx";
import { fetchUpbitTopQuotes } from "../providers/upbit";
import { defaultStockProvider } from "../providers/yahoo";
import {
  MARKET_QUOTE_ASSET_TYPE,
  marketQuoteAssetTypeSchema,
} from "../realtime-types";
import type {
  MarketQuoteAssetType,
  MarketQuotesResponse,
} from "../realtime-types";
import type { UnifiedQuote } from "../schema";

export { MARKET_QUOTE_ASSET_TYPE, marketQuoteAssetTypeSchema };
export type { MarketQuoteAssetType };

export type MarketQuotesCacheHeader = "HIT" | "MISS" | "STALE" | "PARTIAL";

export type FetchMarketQuotesResult = {
  payload: MarketQuotesResponse;
  cacheHeader: MarketQuotesCacheHeader;
};

type SourceCacheOutcome = CacheStatus | "UNAVAILABLE";

const resolveProviderStatus = (
  isStale: boolean,
  updatedAt: number,
  requestStartedAt: number,
): CacheStatus => {
  if (isStale) {
    return "STALE";
  }
  return updatedAt < requestStartedAt ? "HIT" : "MISS";
};

const resolveCacheHeader = (
  outcomes: readonly SourceCacheOutcome[],
): MarketQuotesCacheHeader => {
  const total = outcomes.length;
  let hitCount = 0;
  let staleCount = 0;
  let unavailableCount = 0;

  for (const status of outcomes) {
    if (status === "HIT") {
      hitCount += 1;
    } else if (status === "STALE") {
      staleCount += 1;
    } else if (status === "UNAVAILABLE") {
      unavailableCount += 1;
    }
  }

  if (unavailableCount === 0 && staleCount === 0) {
    return hitCount === total ? "HIT" : "MISS";
  }

  if (staleCount + unavailableCount === total) {
    return "STALE";
  }

  return "PARTIAL";
};

/**
 * Fetches normalized quotes across crypto, US stocks, and KR stocks concurrently
 * with per-source error isolation and stale-cache fallback.
 */
export const fetchMarketQuotes = async (
  assetType: MarketQuoteAssetType = MARKET_QUOTE_ASSET_TYPE.ALL,
): Promise<FetchMarketQuotesResult> => {
  const shouldIncludeCrypto =
    assetType === MARKET_QUOTE_ASSET_TYPE.ALL ||
    assetType === MARKET_QUOTE_ASSET_TYPE.CRYPTO;
  const shouldIncludeUs =
    assetType === MARKET_QUOTE_ASSET_TYPE.ALL ||
    assetType === MARKET_QUOTE_ASSET_TYPE.US;
  const shouldIncludeKr =
    assetType === MARKET_QUOTE_ASSET_TYPE.ALL ||
    assetType === MARKET_QUOTE_ASSET_TYPE.KR;

  const requestStartedAt = Date.now();

  const [fxResult, upbitResult, binanceResult, usResult, krResult] =
    await Promise.all([
      Promise.allSettled([fetchUsdKrwRate()]).then(([res]) => res),
      shouldIncludeCrypto
        ? Promise.allSettled([fetchUpbitTopQuotes(40)]).then(([res]) => res)
        : Promise.resolve(null),
      shouldIncludeCrypto
        ? Promise.allSettled([fetchBinanceUsdtPrices()]).then(([res]) => res)
        : Promise.resolve(null),
      shouldIncludeUs
        ? Promise.allSettled([
            defaultStockProvider.getQuotes(US_STOCK_UNIVERSE),
          ]).then(([res]) => res)
        : Promise.resolve(null),
      shouldIncludeKr
        ? Promise.allSettled([
            defaultStockProvider.getQuotes(KR_STOCK_UNIVERSE),
          ]).then(([res]) => res)
        : Promise.resolve(null),
    ]);

  const sourceStatuses: SourceCacheOutcome[] = [];
  let hasStaleData = false;

  let usdKrwRate: number | null = null;
  if (fxResult.status === "fulfilled") {
    usdKrwRate = fxResult.value.rate;
    sourceStatuses.push(fxResult.value.cacheStatus);
    if (fxResult.value.isStale) {
      hasStaleData = true;
    }
  } else {
    console.warn("[market-quotes] Failed to fetch USD/KRW rate:", fxResult.reason);
    sourceStatuses.push("UNAVAILABLE");
    hasStaleData = true;
  }

  let binanceUsdtPrices: Record<string, number> = {};
  if (binanceResult !== null) {
    if (binanceResult.status === "fulfilled") {
      binanceUsdtPrices = binanceResult.value.data;
      sourceStatuses.push(
        resolveProviderStatus(
          binanceResult.value.isStale,
          binanceResult.value.updatedAt,
          requestStartedAt,
        ),
      );
      if (binanceResult.value.isStale) {
        hasStaleData = true;
      }
    } else {
      console.warn(
        "[market-quotes] Failed to fetch Binance USDT prices:",
        binanceResult.reason,
      );
      sourceStatuses.push("UNAVAILABLE");
      hasStaleData = true;
    }
  }

  const quotes: UnifiedQuote[] = [];

  if (upbitResult !== null) {
    if (upbitResult.status === "fulfilled") {
      const isUpbitStale = upbitResult.value.isStale;
      sourceStatuses.push(
        resolveProviderStatus(
          isUpbitStale,
          upbitResult.value.updatedAt,
          requestStartedAt,
        ),
      );
      if (isUpbitStale) {
        hasStaleData = true;
      }

      for (const quote of upbitResult.value.data) {
        const binanceUsdtPrice = binanceUsdtPrices[quote.code];
        const kimchiResult =
          binanceUsdtPrice !== undefined && usdKrwRate !== null
            ? calculateKimchiPremium(quote.price, binanceUsdtPrice, usdKrwRate)
            : null;

        quotes.push({
          ...quote,
          ...(binanceUsdtPrice !== undefined ? { binanceUsdtPrice } : {}),
          ...(kimchiResult !== null
            ? { kimchiPremium: kimchiResult.premiumPercent }
            : {}),
          ...(isUpbitStale ? { isStale: true } : {}),
        });
      }
    } else {
      console.warn(
        "[market-quotes] Failed to fetch Upbit top quotes:",
        upbitResult.reason,
      );
      sourceStatuses.push("UNAVAILABLE");
      hasStaleData = true;
    }
  }

  if (usResult !== null) {
    if (usResult.status === "fulfilled") {
      const isUsStale = usResult.value.isStale;
      sourceStatuses.push(
        resolveProviderStatus(
          isUsStale,
          usResult.value.updatedAt,
          requestStartedAt,
        ),
      );
      if (isUsStale) {
        hasStaleData = true;
      }

      for (const quote of usResult.value.data) {
        quotes.push(isUsStale ? { ...quote, isStale: true } : quote);
      }
    } else {
      console.warn(
        "[market-quotes] Failed to fetch US stock quotes:",
        usResult.reason,
      );
      sourceStatuses.push("UNAVAILABLE");
      hasStaleData = true;
    }
  }

  if (krResult !== null) {
    if (krResult.status === "fulfilled") {
      const isKrStale = krResult.value.isStale;
      sourceStatuses.push(
        resolveProviderStatus(
          isKrStale,
          krResult.value.updatedAt,
          requestStartedAt,
        ),
      );
      if (isKrStale) {
        hasStaleData = true;
      }

      for (const quote of krResult.value.data) {
        quotes.push(isKrStale ? { ...quote, isStale: true } : quote);
      }
    } else {
      console.warn(
        "[market-quotes] Failed to fetch KR stock quotes:",
        krResult.reason,
      );
      sourceStatuses.push("UNAVAILABLE");
      hasStaleData = true;
    }
  }

  return {
    payload: {
      quotes,
      binanceUsdtPrices,
      usdKrwRate,
      hasStaleData,
      updatedAt: Date.now(),
    },
    cacheHeader: resolveCacheHeader(sourceStatuses),
  };
};
