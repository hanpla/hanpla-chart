import "server-only";

import type { CacheStatus } from "../../cache/server-ttl-cache";
import { calculateKimchiPremium } from "../../math/decimal";
import { fetchBinanceUsdtPrices } from "../providers/binance";
import { fetchUsdKrwRate } from "../providers/fx";
import { fetchUpbitKrwMarkets, fetchUpbitSingleQuote } from "../providers/upbit";
import { defaultStockProvider } from "../providers/yahoo";
import { ASSET_CLASS, parseCanonicalSymbol } from "../schema";
import type { AssetSummary, UnifiedQuote } from "../schema";

export type AssetSummaryCacheHeader = "HIT" | "MISS" | "STALE" | "PARTIAL";

export type AssetSummaryPayload = {
  summary: AssetSummary;
  usdKrwRate: number | null;
  isStale: boolean;
  updatedAt: number;
};

export type FetchAssetSummaryResult =
  | {
      ok: true;
      payload: AssetSummaryPayload;
      cacheHeader: AssetSummaryCacheHeader;
    }
  | {
      ok: false;
      errorCode: "INVALID_SYMBOL" | "NOT_FOUND" | "UPSTREAM_ERROR";
      message: string;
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
): AssetSummaryCacheHeader => {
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

const isNotFoundMessage = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  const lower = error.message.toLowerCase();
  return (
    lower.includes("not found") ||
    lower.includes("(404)") ||
    lower.includes("(400)") ||
    lower.includes("unable to resolve yahoo symbol") ||
    lower.includes("no data found")
  );
};

/**
 * Fetches normalized asset summary (crypto or stock) with FX rate and Kimchi Premium.
 */
export const fetchAssetSummary = async (
  rawSymbol: string,
): Promise<FetchAssetSummaryResult> => {
  const parsed = parseCanonicalSymbol(rawSymbol);
  if (!parsed) {
    return {
      ok: false,
      errorCode: "INVALID_SYMBOL",
      message: `Invalid canonical symbol: ${rawSymbol}`,
    };
  }

  const requestStartedAt = Date.now();

  if (parsed.assetClass === ASSET_CLASS.CRYPTO) {
    const [upbitResult, binanceResult, fxResult] = await Promise.allSettled([
      fetchUpbitSingleQuote(parsed.code),
      fetchBinanceUsdtPrices(),
      fetchUsdKrwRate(),
    ]);

    if (upbitResult.status === "rejected") {
      let isMissingMarket = isNotFoundMessage(upbitResult.reason);
      if (!isMissingMarket) {
        try {
          const marketsResult = await fetchUpbitKrwMarkets();
          isMissingMarket = !marketsResult.data.some(
            (market) => market.code === parsed.code,
          );
        } catch (marketError: unknown) {
          console.warn(
            "[asset-summary] Failed to verify Upbit market existence:",
            marketError,
          );
        }
      }

      if (isMissingMarket) {
        return {
          ok: false,
          errorCode: "NOT_FOUND",
          message: `Asset not found: ${parsed.symbol}`,
        };
      }

      console.warn(
        `[asset-summary] Upbit summary fetch failed for ${parsed.symbol}:`,
        upbitResult.reason,
      );
      return {
        ok: false,
        errorCode: "UPSTREAM_ERROR",
        message: `Failed to fetch asset summary for ${parsed.symbol}`,
      };
    }

    const sourceStatuses: SourceCacheOutcome[] = [
      resolveProviderStatus(
        upbitResult.value.isStale,
        upbitResult.value.updatedAt,
        requestStartedAt,
      ),
    ];
    let hasStaleData = upbitResult.value.isStale;

    let usdKrwRate: number | null = null;
    if (fxResult.status === "fulfilled") {
      usdKrwRate = fxResult.value.rate;
      sourceStatuses.push(fxResult.value.cacheStatus);
      if (fxResult.value.isStale) {
        hasStaleData = true;
      }
    } else {
      console.warn(
        "[asset-summary] Failed to fetch USD/KRW rate:",
        fxResult.reason,
      );
      sourceStatuses.push("UNAVAILABLE");
      hasStaleData = true;
    }

    let binanceUsdtPrice: number | undefined;
    if (binanceResult.status === "fulfilled") {
      binanceUsdtPrice = binanceResult.value.data[parsed.code];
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
        "[asset-summary] Failed to fetch Binance USDT prices:",
        binanceResult.reason,
      );
      sourceStatuses.push("UNAVAILABLE");
      hasStaleData = true;
    }

    const baseQuote = upbitResult.value.data;
    const kimchiResult =
      binanceUsdtPrice !== undefined && usdKrwRate !== null
        ? calculateKimchiPremium(baseQuote.price, binanceUsdtPrice, usdKrwRate)
        : null;

    const quote: UnifiedQuote = {
      ...baseQuote,
      ...(binanceUsdtPrice !== undefined ? { binanceUsdtPrice } : {}),
      ...(kimchiResult !== null
        ? { kimchiPremium: kimchiResult.premiumPercent }
        : {}),
      ...(upbitResult.value.isStale ? { isStale: true } : {}),
    };

    return {
      ok: true,
      payload: {
        summary: {
          quote,
          exchangeName: "Upbit",
          timezone: "Asia/Seoul",
        },
        usdKrwRate,
        isStale: hasStaleData,
        updatedAt: upbitResult.value.updatedAt,
      },
      cacheHeader: resolveCacheHeader(sourceStatuses),
    };
  }

  const [stockResult, fxResult] = await Promise.allSettled([
    defaultStockProvider.getSummary(parsed.symbol),
    fetchUsdKrwRate(),
  ]);

  if (stockResult.status === "rejected") {
    if (isNotFoundMessage(stockResult.reason)) {
      return {
        ok: false,
        errorCode: "NOT_FOUND",
        message: `Asset not found: ${parsed.symbol}`,
      };
    }

    console.warn(
      `[asset-summary] Stock summary fetch failed for ${parsed.symbol}:`,
      stockResult.reason,
    );
    return {
      ok: false,
      errorCode: "UPSTREAM_ERROR",
      message: `Failed to fetch asset summary for ${parsed.symbol}`,
    };
  }

  const summary = stockResult.value.data;
  if (summary.quote.price <= 0 && summary.quote.prevClose <= 0) {
    return {
      ok: false,
      errorCode: "NOT_FOUND",
      message: `Asset not found: ${parsed.symbol}`,
    };
  }

  const sourceStatuses: SourceCacheOutcome[] = [
    resolveProviderStatus(
      stockResult.value.isStale,
      stockResult.value.updatedAt,
      requestStartedAt,
    ),
  ];
  let hasStaleData = stockResult.value.isStale;

  let usdKrwRate: number | null = null;
  if (fxResult.status === "fulfilled") {
    usdKrwRate = fxResult.value.rate;
    sourceStatuses.push(fxResult.value.cacheStatus);
    if (fxResult.value.isStale) {
      hasStaleData = true;
    }
  } else {
    console.warn(
      "[asset-summary] Failed to fetch USD/KRW rate:",
      fxResult.reason,
    );
    sourceStatuses.push("UNAVAILABLE");
    hasStaleData = true;
  }

  return {
    ok: true,
    payload: {
      summary: stockResult.value.isStale
        ? { ...summary, quote: { ...summary.quote, isStale: true } }
        : summary,
      usdKrwRate,
      isStale: hasStaleData,
      updatedAt: stockResult.value.updatedAt,
    },
    cacheHeader: resolveCacheHeader(sourceStatuses),
  };
};
