import "server-only";

import Big from "big.js";
import YahooFinance from "yahoo-finance2";
import { z } from "zod";

import { serverCache } from "@/lib/cache/server-ttl-cache";
import type { CacheStatus } from "@/lib/cache/server-ttl-cache";
import { fetchUsdKrwRate } from "@/lib/market/providers/fx";
import { calculateChange, calculateChangeRate } from "@/lib/math/decimal";

import { MACRO_INDICATOR_ID } from "../schema";
import type { MacroIndicator, MacroIndicatorId, MacroSnapshot } from "../schema";

export type MacroCacheHeader = "HIT" | "MISS" | "STALE" | "PARTIAL";

export type MacroFetchResult = {
  snapshot: MacroSnapshot;
  cacheHeader: MacroCacheHeader;
};

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const HOUR_MS = 60 * 60_000;
const YAHOO_INDEX_TTL_MS = 60_000;
const YAHOO_INDEX_MAX_STALE_MS = 24 * HOUR_MS;
const BTC_DOMINANCE_TTL_MS = 300_000;
const BTC_DOMINANCE_MAX_STALE_MS = 6 * HOUR_MS;
const FEAR_GREED_TTL_MS = 600_000;
const FEAR_GREED_MAX_STALE_MS = 24 * HOUR_MS;
const EXTERNAL_FETCH_TIMEOUT_MS = 8_000;

const COINGECKO_GLOBAL_URL = "https://api.coingecko.com/api/v3/global";
const ALTERNATIVE_FNG_URL = "https://api.alternative.me/fng/?limit=2";

const coinGeckoGlobalResponseSchema = z.object({
  data: z.object({
    market_cap_percentage: z.object({
      btc: z.number().finite().min(0).max(100),
    }),
  }),
});

const fearGreedEntrySchema = z.object({
  value: z.coerce.number().finite().min(0).max(100),
  value_classification: z.string().min(1),
});

const alternativeFngResponseSchema = z.object({
  data: z.array(fearGreedEntrySchema).min(1),
});

type IndicatorOutcome = {
  indicator: MacroIndicator;
  cacheStatus: CacheStatus | "UNAVAILABLE";
};

const addThousandsCommas = (numericStr: string): string => {
  const [integerPart, fractionPart] = numericStr.split(".");
  const formattedInt = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fractionPart !== undefined
    ? `${formattedInt}.${fractionPart}`
    : formattedInt;
};

const formatDecimalValue = (value: number, decimals = 2): string =>
  addThousandsCommas(new Big(value).toFixed(decimals, Big.roundHalfUp));

const isPositiveFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const buildUnavailableIndicator = (
  id: MacroIndicatorId,
  label: string,
): IndicatorOutcome => ({
  indicator: {
    id,
    label,
    value: null,
    displayValue: "-",
    changeRate: null,
    subLabel: null,
    isStale: true,
    isUnavailable: true,
    updatedAt: null,
  },
  cacheStatus: "UNAVAILABLE",
});

const fetchUsdKrwIndicator = async (): Promise<IndicatorOutcome> => {
  const fx = await fetchUsdKrwRate();
  return {
    indicator: {
      id: MACRO_INDICATOR_ID.USD_KRW,
      label: "USD/KRW",
      value: fx.rate,
      displayValue: formatDecimalValue(fx.rate, 2),
      changeRate: fx.changeRate,
      subLabel: null,
      isStale: fx.isStale,
      isUnavailable: false,
      updatedAt: fx.updatedAt,
    },
    cacheStatus: fx.cacheStatus,
  };
};

type CachedYahooIndexPayload = {
  value: number;
  changeRate: number;
};

const fetchYahooIndexIndicator = async (
  id: MacroIndicatorId,
  label: string,
  yahooSymbol: string,
): Promise<IndicatorOutcome> => {
  const cacheKey = `macro:yahoo:${yahooSymbol}`;
  const result = await serverCache.getOrFetch<CachedYahooIndexPayload>(
    cacheKey,
    async () => {
      const quote = await yahooFinance.quote(yahooSymbol);
      const rawPrice =
        quote?.regularMarketPrice ?? quote?.regularMarketPreviousClose;

      if (!isPositiveFiniteNumber(rawPrice)) {
        throw new Error(`Yahoo Finance returned invalid quote for ${yahooSymbol}.`);
      }

      const rawPrevClose = quote?.regularMarketPreviousClose;
      const prevClose = isPositiveFiniteNumber(rawPrevClose)
        ? rawPrevClose
        : rawPrice;

      const changeRate =
        calculateChangeRate(rawPrice, prevClose) ??
        (typeof quote?.regularMarketChangePercent === "number" &&
        Number.isFinite(quote.regularMarketChangePercent)
          ? new Big(quote.regularMarketChangePercent)
              .round(2, Big.roundHalfUp)
              .toNumber()
          : 0);

      return {
        value: rawPrice,
        changeRate,
      };
    },
    {
      ttlMs: YAHOO_INDEX_TTL_MS,
      maxStaleMs: YAHOO_INDEX_MAX_STALE_MS,
    },
  );

  return {
    indicator: {
      id,
      label,
      value: result.data.value,
      displayValue: formatDecimalValue(result.data.value, 2),
      changeRate: result.data.changeRate,
      subLabel: null,
      isStale: result.isStale,
      isUnavailable: false,
      updatedAt: result.updatedAt,
    },
    cacheStatus: result.cacheStatus,
  };
};

const fetchBtcDominanceIndicator = async (): Promise<IndicatorOutcome> => {
  const result = await serverCache.getOrFetch<number>(
    "macro:coingecko:btc-dominance",
    async () => {
      const response = await fetch(COINGECKO_GLOBAL_URL, {
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error(`CoinGecko /global failed with status ${response.status}.`);
      }

      const rawJson: unknown = await response.json();
      const parsed = coinGeckoGlobalResponseSchema.parse(rawJson);
      return new Big(parsed.data.market_cap_percentage.btc)
        .round(2, Big.roundHalfUp)
        .toNumber();
    },
    {
      ttlMs: BTC_DOMINANCE_TTL_MS,
      maxStaleMs: BTC_DOMINANCE_MAX_STALE_MS,
    },
  );

  return {
    indicator: {
      id: MACRO_INDICATOR_ID.BTC_DOMINANCE,
      label: "BTC.D",
      value: result.data,
      displayValue: `${new Big(result.data).toFixed(2, Big.roundHalfUp)}%`,
      changeRate: null,
      subLabel: null,
      isStale: result.isStale,
      isUnavailable: false,
      updatedAt: result.updatedAt,
    },
    cacheStatus: result.cacheStatus,
  };
};

type CachedFearGreedPayload = {
  value: number;
  classification: string;
  delta: number | null;
};

const fetchFearGreedIndicator = async (): Promise<IndicatorOutcome> => {
  const result = await serverCache.getOrFetch<CachedFearGreedPayload>(
    "macro:alternative:fear-greed",
    async () => {
      const response = await fetch(ALTERNATIVE_FNG_URL, {
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error(`Alternative.me /fng failed with status ${response.status}.`);
      }

      const rawJson: unknown = await response.json();
      const parsed = alternativeFngResponseSchema.parse(rawJson);
      const latest = parsed.data[0];
      const previous = parsed.data[1];

      const latestScore = Math.round(latest.value);
      const delta = previous
        ? calculateChange(latestScore, Math.round(previous.value))
        : null;

      return {
        value: latestScore,
        classification: latest.value_classification,
        delta,
      };
    },
    {
      ttlMs: FEAR_GREED_TTL_MS,
      maxStaleMs: FEAR_GREED_MAX_STALE_MS,
    },
  );

  return {
    indicator: {
      id: MACRO_INDICATOR_ID.FEAR_GREED,
      label: "F&G",
      value: result.data.value,
      displayValue: String(result.data.value),
      changeRate: result.data.delta,
      subLabel: result.data.classification,
      isStale: result.isStale,
      isUnavailable: false,
      updatedAt: result.updatedAt,
    },
    cacheStatus: result.cacheStatus,
  };
};

const resolveCacheHeader = (
  outcomes: readonly IndicatorOutcome[],
): MacroCacheHeader => {
  const total = outcomes.length;
  let hitCount = 0;
  let staleCount = 0;
  let unavailableCount = 0;

  for (const outcome of outcomes) {
    if (outcome.cacheStatus === "HIT") {
      hitCount += 1;
    } else if (outcome.cacheStatus === "STALE") {
      staleCount += 1;
    } else if (outcome.cacheStatus === "UNAVAILABLE") {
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
 * Fetches all 6 macro indicators concurrently with per-source error isolation
 * and stale-cache fallback.
 */
export const fetchMacroSnapshot = async (): Promise<MacroFetchResult> => {
  const indicatorTasks: readonly {
    id: MacroIndicatorId;
    label: string;
    run: () => Promise<IndicatorOutcome>;
  }[] = [
    {
      id: MACRO_INDICATOR_ID.USD_KRW,
      label: "USD/KRW",
      run: fetchUsdKrwIndicator,
    },
    {
      id: MACRO_INDICATOR_ID.NASDAQ,
      label: "NASDAQ",
      run: () =>
        fetchYahooIndexIndicator(MACRO_INDICATOR_ID.NASDAQ, "NASDAQ", "^IXIC"),
    },
    {
      id: MACRO_INDICATOR_ID.SP500,
      label: "S&P 500",
      run: () =>
        fetchYahooIndexIndicator(MACRO_INDICATOR_ID.SP500, "S&P 500", "^GSPC"),
    },
    {
      id: MACRO_INDICATOR_ID.KOSPI,
      label: "KOSPI",
      run: () =>
        fetchYahooIndexIndicator(MACRO_INDICATOR_ID.KOSPI, "KOSPI", "^KS11"),
    },
    {
      id: MACRO_INDICATOR_ID.BTC_DOMINANCE,
      label: "BTC.D",
      run: fetchBtcDominanceIndicator,
    },
    {
      id: MACRO_INDICATOR_ID.FEAR_GREED,
      label: "F&G",
      run: fetchFearGreedIndicator,
    },
  ];

  const settled = await Promise.allSettled(indicatorTasks.map((task) => task.run()));

  const outcomes: IndicatorOutcome[] = settled.map((result, index) => {
    const task = indicatorTasks[index];
    if (result.status === "fulfilled") {
      return result.value;
    }
    console.warn(`[macro] Failed to fetch indicator "${task.id}":`, result.reason);
    return buildUnavailableIndicator(task.id, task.label);
  });

  const indicators = outcomes.map((outcome) => outcome.indicator);
  const usdKrwIndicator = indicators.find(
    (item) => item.id === MACRO_INDICATOR_ID.USD_KRW,
  );
  const hasStaleData = indicators.some(
    (item) => item.isStale || item.isUnavailable,
  );

  return {
    snapshot: {
      indicators,
      usdKrwRate: usdKrwIndicator?.value ?? null,
      updatedAt: Date.now(),
      hasStaleData,
    },
    cacheHeader: resolveCacheHeader(outcomes),
  };
};
