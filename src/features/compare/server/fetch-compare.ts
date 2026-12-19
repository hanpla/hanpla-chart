import "server-only";

import { serverCache } from "@/lib/cache/server-ttl-cache";
import type { CacheStatus } from "@/lib/cache/server-ttl-cache";
import {
  CRYPTO_SEED_NAMES,
  findStockUniverseItem,
} from "@/lib/market/constants";
import {
  fetchUpbitCandles,
  fetchUpbitKrwMarkets,
} from "@/lib/market/providers/upbit";
import type { UpbitKrwMarket } from "@/lib/market/providers/upbit";
import { defaultStockProvider } from "@/lib/market/providers/yahoo";
import {
  ASSET_CLASS,
  CANDLE_INTERVAL,
  CURRENCY,
  parseCanonicalSymbol,
} from "@/lib/market/schema";
import type {
  CandlePoint,
  ParsedCanonicalSymbol,
} from "@/lib/market/schema";

import { MAX_COMPARE_SYMBOLS } from "../constants";
import {
  getRangeCutoffDate,
  normalizeCompareSeries,
} from "../lib/normalize-returns";
import type { RawCompareAsset } from "../lib/normalize-returns";
import {
  DEFAULT_COMPARE_RANGE,
  compareRangeSchema,
} from "../schema";
import type {
  CompareFailedSymbol,
  CompareRange,
  CompareResponse,
} from "../schema";

const COMPARE_CACHE_TTL_MS = 5 * 60_000;
const DAY_SECONDS = 24 * 60 * 60;
const UPBIT_PAGE_LIMIT = 200;
const STOCK_DAILY_LIMIT = 320;
const CUTOFF_BUFFER_SECONDS = 5 * DAY_SECONDS;

export type FetchCompareResult =
  | {
      ok: true;
      payload: CompareResponse;
      cacheHeader: CacheStatus;
    }
  | {
      ok: false;
      errorCode: "INVALID_PARAMS" | "UPSTREAM_ERROR";
      message: string;
    };

type ValidatedCompareParams = {
  symbols: ParsedCanonicalSymbol[];
  range: CompareRange;
};

const validateCompareParams = (
  rawSymbols: string | null | undefined,
  rawRange: string | null | undefined,
):
  | { ok: true; data: ValidatedCompareParams }
  | { ok: false; message: string } => {
  if (!rawSymbols || rawSymbols.trim().length === 0) {
    return {
      ok: false,
      message: "At least 1 canonical symbol is required in `symbols`.",
    };
  }

  const tokens = rawSymbols
    .split(",")
    .map((token) => token.trim())
    .filter((token) => token.length > 0);

  if (tokens.length === 0) {
    return {
      ok: false,
      message: "At least 1 canonical symbol is required in `symbols`.",
    };
  }

  const seen = new Set<string>();
  const symbols: ParsedCanonicalSymbol[] = [];

  for (const token of tokens) {
    const parsed = parseCanonicalSymbol(token);
    if (!parsed) {
      return {
        ok: false,
        message: `Invalid canonical symbol: ${token}`,
      };
    }
    if (seen.has(parsed.symbol)) {
      continue;
    }
    seen.add(parsed.symbol);
    symbols.push(parsed);
  }

  if (symbols.length === 0) {
    return {
      ok: false,
      message: "At least 1 valid canonical symbol is required.",
    };
  }

  if (symbols.length > MAX_COMPARE_SYMBOLS) {
    return {
      ok: false,
      message: `Maximum ${MAX_COMPARE_SYMBOLS} symbols can be compared at once.`,
    };
  }

  let range: CompareRange = DEFAULT_COMPARE_RANGE;
  if (rawRange !== null && rawRange !== undefined && rawRange.trim().length > 0) {
    const parsedRange = compareRangeSchema.safeParse(rawRange.trim().toUpperCase());
    if (!parsedRange.success) {
      return {
        ok: false,
        message: `Invalid range parameter: ${rawRange}`,
      };
    }
    range = parsedRange.data;
  }

  return { ok: true, data: { symbols, range } };
};

const mergeCandlesAscending = (
  first: readonly CandlePoint[],
  second: readonly CandlePoint[],
): CandlePoint[] => {
  const byTime = new Map<number, CandlePoint>();
  for (const bar of first) {
    byTime.set(bar.time, bar);
  }
  for (const bar of second) {
    byTime.set(bar.time, bar);
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
};

const fetchCryptoDailyHistory = async (
  code: string,
  cutoffSeconds: number,
): Promise<{ candles: CandlePoint[]; isStale: boolean }> => {
  const page1 = await fetchUpbitCandles(
    code,
    CANDLE_INTERVAL.D1,
    UPBIT_PAGE_LIMIT,
  );

  let candles = page1.data;
  let isStale = page1.isStale;
  const earliest = candles[0];

  if (
    earliest &&
    candles.length >= UPBIT_PAGE_LIMIT &&
    earliest.time > cutoffSeconds - CUTOFF_BUFFER_SECONDS
  ) {
    try {
      const page2 = await fetchUpbitCandles(
        code,
        CANDLE_INTERVAL.D1,
        UPBIT_PAGE_LIMIT,
        earliest.time,
      );
      candles = mergeCandlesAscending(page2.data, candles);
      isStale = isStale || page2.isStale;
    } catch (error: unknown) {
      console.warn(
        `[compare] Secondary Upbit page fetch failed for ${code}; proceeding with latest ${candles.length} daily bars.`,
        error,
      );
    }
  }

  return { candles, isStale };
};

const resolveStockNames = async (
  parsed: ParsedCanonicalSymbol,
): Promise<{ name: string; englishName: string }> => {
  const universeItem = findStockUniverseItem(parsed.symbol);
  if (universeItem) {
    return {
      name: universeItem.name,
      englishName: universeItem.englishName,
    };
  }

  try {
    const searchResult = await defaultStockProvider.search(parsed.code);
    const matched = searchResult.data.find(
      (item) => item.symbol === parsed.symbol,
    );
    if (matched) {
      return {
        name: matched.name,
        englishName: matched.englishName,
      };
    }
  } catch (error: unknown) {
    console.warn(
      `[compare] Failed to resolve stock display name for ${parsed.symbol}:`,
      error,
    );
  }

  return {
    name: parsed.code,
    englishName: parsed.code,
  };
};

const reorderResponseBySymbols = (
  response: CompareResponse,
  orderedSymbols: readonly ParsedCanonicalSymbol[],
): CompareResponse => {
  const orderIndex = new Map(
    orderedSymbols.map((item, index) => [item.symbol, index]),
  );
  const reorderedSeries = [...response.series].sort(
    (a, b) =>
      (orderIndex.get(a.symbol) ?? Number.MAX_SAFE_INTEGER) -
      (orderIndex.get(b.symbol) ?? Number.MAX_SAFE_INTEGER),
  );

  return {
    ...response,
    series: reorderedSeries,
  };
};

const buildFailureReason = (
  parsed: ParsedCanonicalSymbol,
  error: unknown,
  upbitMarketsMap: Map<string, UpbitKrwMarket> | null,
): string => {
  if (
    parsed.assetClass === ASSET_CLASS.CRYPTO &&
    upbitMarketsMap &&
    upbitMarketsMap.size > 0 &&
    !upbitMarketsMap.has(parsed.code)
  ) {
    return "업비트 원화 마켓에서 지원하지 않는 종목입니다.";
  }

  if (error instanceof Error) {
    const lower = error.message.toLowerCase();
    if (lower.includes("not found") || lower.includes("(404)")) {
      return "종목 데이터를 찾을 수 없습니다.";
    }
  }

  return "시세 데이터를 불러오지 못했습니다.";
};

const loadAndNormalizeCompare = async (
  symbols: readonly ParsedCanonicalSymbol[],
  range: CompareRange,
): Promise<CompareResponse> => {
  const now = new Date();
  const cutoffDate = getRangeCutoffDate(range, now);
  const cutoffSeconds = Math.floor(Date.parse(`${cutoffDate}T00:00:00Z`) / 1000);
  const hasCrypto = symbols.some(
    (item) => item.assetClass === ASSET_CLASS.CRYPTO,
  );

  let upbitMarketsMap: Map<string, UpbitKrwMarket> | null = null;
  if (hasCrypto) {
    try {
      const marketsResult = await fetchUpbitKrwMarkets();
      upbitMarketsMap = new Map(
        marketsResult.data.map((market) => [market.code, market]),
      );
    } catch (error: unknown) {
      console.warn(
        "[compare] Failed to load Upbit KRW market directory; falling back to seed names.",
        error,
      );
    }
  }

  const settled = await Promise.allSettled(
    symbols.map(async (parsed): Promise<RawCompareAsset> => {
      if (parsed.assetClass === ASSET_CLASS.CRYPTO) {
        const history = await fetchCryptoDailyHistory(
          parsed.code,
          cutoffSeconds,
        );
        const marketInfo = upbitMarketsMap?.get(parsed.code);
        const seed = CRYPTO_SEED_NAMES[parsed.code];

        return {
          symbol: parsed.symbol,
          code: parsed.code,
          name: marketInfo?.koreanName ?? seed?.name ?? parsed.code,
          englishName:
            marketInfo?.englishName ?? seed?.englishName ?? parsed.code,
          assetClass: ASSET_CLASS.CRYPTO,
          currency: CURRENCY.KRW,
          candles: history.candles,
          isStale: history.isStale,
        };
      }

      const [candlesResult, names] = await Promise.all([
        defaultStockProvider.getCandles(
          parsed.symbol,
          CANDLE_INTERVAL.D1,
          STOCK_DAILY_LIMIT,
        ),
        resolveStockNames(parsed),
      ]);

      return {
        symbol: parsed.symbol,
        code: parsed.code,
        name: names.name,
        englishName: names.englishName,
        assetClass: parsed.assetClass,
        currency:
          parsed.assetClass === ASSET_CLASS.US_STOCK
            ? CURRENCY.USD
            : CURRENCY.KRW,
        candles: candlesResult.data,
        isStale: candlesResult.isStale,
      };
    }),
  );

  const assets: RawCompareAsset[] = [];
  const initialFailed: CompareFailedSymbol[] = [];

  for (let i = 0; i < settled.length; i += 1) {
    const outcome = settled[i];
    const parsed = symbols[i];
    if (!outcome || !parsed) {
      continue;
    }

    if (outcome.status === "fulfilled") {
      assets.push(outcome.value);
    } else {
      console.warn(
        `[compare] Daily candle fetch failed for ${parsed.symbol}:`,
        outcome.reason,
      );
      initialFailed.push({
        symbol: parsed.symbol,
        reason: buildFailureReason(parsed, outcome.reason, upbitMarketsMap),
      });
    }
  }

  return normalizeCompareSeries({
    range,
    assets,
    initialFailed,
    now,
    updatedAt: Date.now(),
  });
};

/**
 * Orchestrates multi-asset daily candle fetching, calendar alignment, and
 * normalized return calculation with server-side TTL caching.
 */
export const fetchCompareData = async (rawQuery: {
  rawSymbols?: string | null;
  rawRange?: string | null;
}): Promise<FetchCompareResult> => {
  const validated = validateCompareParams(
    rawQuery.rawSymbols,
    rawQuery.rawRange,
  );
  if (!validated.ok) {
    return {
      ok: false,
      errorCode: "INVALID_PARAMS",
      message: validated.message,
    };
  }

  const { symbols, range } = validated.data;
  const sortedCanonical = symbols.map((item) => item.symbol).sort();
  const cacheKey = `compare:${sortedCanonical.join(",")}:${range}`;

  try {
    const cachedResult = await serverCache.getOrFetch(
      cacheKey,
      async (): Promise<CompareResponse> => {
        const response = await loadAndNormalizeCompare(symbols, range);
        if (response.series.length === 0) {
          throw new Error(
            "Unable to load valid daily candle data for any requested symbol.",
          );
        }
        return response;
      },
      { ttlMs: COMPARE_CACHE_TTL_MS },
    );

    const reordered = reorderResponseBySymbols(cachedResult.data, symbols);
    const isEffectiveStale = cachedResult.isStale || reordered.isStale;
    const payload: CompareResponse = {
      ...reordered,
      isStale: isEffectiveStale,
      updatedAt: cachedResult.isStale
        ? cachedResult.updatedAt
        : reordered.updatedAt,
    };

    // Avoid pinning transient partial failures or upstream-stale snapshots in the shared 5m cache.
    if (
      cachedResult.cacheStatus === "MISS" &&
      (payload.failedSymbols.length > 0 || reordered.isStale)
    ) {
      serverCache.invalidate(cacheKey);
    }

    const cacheHeader: CacheStatus = isEffectiveStale
      ? "STALE"
      : cachedResult.cacheStatus;

    return {
      ok: true,
      payload,
      cacheHeader,
    };
  } catch (error: unknown) {
    console.warn(`[compare] Failed to build compare payload (${cacheKey}):`, error);
    return {
      ok: false,
      errorCode: "UPSTREAM_ERROR",
      message: "비교 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }
};
