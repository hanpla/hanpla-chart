import "server-only";

import { z } from "zod";

import {
  CRYPTO_SEED_NAMES,
  KR_STOCK_UNIVERSE,
  US_STOCK_UNIVERSE,
} from "../constants";
import type { StockUniverseItem } from "../constants";
import { fetchUpbitKrwMarkets } from "../providers/upbit";
import type { UpbitKrwMarket } from "../providers/upbit";
import { defaultStockProvider } from "../providers/yahoo";
import { ASSET_CLASS, CURRENCY, toCanonicalSymbol } from "../schema";
import type { SearchResultItem } from "../schema";

const MAX_SEARCH_QUERY_LENGTH = 50;
const MAX_SEARCH_RESULTS = 20;

export const searchQuerySchema = z
  .string()
  .trim()
  .max(MAX_SEARCH_QUERY_LENGTH);

export type MarketSearchPayload = {
  results: SearchResultItem[];
  isStale: boolean;
  updatedAt: number;
};

export type SearchMarketResult =
  | {
      ok: true;
      payload: MarketSearchPayload;
      cacheHeader: "HIT" | "MISS" | "STALE" | "PARTIAL";
    }
  | {
      ok: false;
      errorCode: "INVALID_QUERY";
      message: string;
    };

type ScoredSearchItem = {
  item: SearchResultItem;
  score: number;
};

const scoreMatch = (
  lowerQuery: string,
  code: string,
  name: string,
  englishName: string,
): number => {
  const lowerCode = code.toLowerCase();
  const lowerName = name.toLowerCase();
  const lowerEnglish = englishName.toLowerCase();

  if (lowerCode === lowerQuery) {
    return 100;
  }
  if (lowerName === lowerQuery || lowerEnglish === lowerQuery) {
    return 90;
  }
  if (lowerCode.startsWith(lowerQuery)) {
    return 80;
  }
  if (lowerName.startsWith(lowerQuery) || lowerEnglish.startsWith(lowerQuery)) {
    return 70;
  }
  if (lowerCode.includes(lowerQuery)) {
    return 60;
  }
  if (lowerName.includes(lowerQuery) || lowerEnglish.includes(lowerQuery)) {
    return 50;
  }
  return 0;
};

const mapStockUniverseToSearchItem = (
  stock: StockUniverseItem,
): SearchResultItem => ({
  symbol: stock.symbol,
  code: stock.code,
  name: stock.name,
  englishName: stock.englishName,
  assetClass: stock.assetClass,
  currency: stock.currency,
  exchange: stock.exchange,
  yahooSymbol: stock.yahooSymbol,
});

const mapUpbitMarketToSearchItem = (
  market: UpbitKrwMarket,
): SearchResultItem => {
  const seed = CRYPTO_SEED_NAMES[market.code];
  return {
    symbol: toCanonicalSymbol(ASSET_CLASS.CRYPTO, market.code),
    code: market.code,
    name: market.koreanName || seed?.name || market.code,
    englishName: market.englishName || seed?.englishName || market.code,
    assetClass: ASSET_CLASS.CRYPTO,
    currency: CURRENCY.KRW,
    exchange: "Upbit",
  };
};

/**
 * Searches curated stock universes, cached Upbit KRW markets, and external stock provider.
 */
export const searchMarketAssets = async (
  rawQuery: string,
): Promise<SearchMarketResult> => {
  const parsedQuery = searchQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return {
      ok: false,
      errorCode: "INVALID_QUERY",
      message:
        parsedQuery.error.issues[0]?.message ??
        `Search query must be ${MAX_SEARCH_QUERY_LENGTH} characters or less.`,
    };
  }

  const query = parsedQuery.data;
  if (query.length === 0) {
    return {
      ok: true,
      payload: {
        results: [],
        isStale: false,
        updatedAt: Date.now(),
      },
      cacheHeader: "HIT",
    };
  }

  const lowerQuery = query.toLowerCase();
  const requestStartedAt = Date.now();
  const shouldQueryExternal = query.length >= 2;

  const [upbitMarketsOutcome, externalSearchOutcome] = await Promise.allSettled(
    [
      fetchUpbitKrwMarkets(),
      shouldQueryExternal
        ? defaultStockProvider.search(query)
        : Promise.resolve(null),
    ],
  );

  const scoredLocal: ScoredSearchItem[] = [];

  for (const stock of US_STOCK_UNIVERSE) {
    const score = scoreMatch(
      lowerQuery,
      stock.code,
      stock.name,
      stock.englishName,
    );
    if (score > 0) {
      scoredLocal.push({
        item: mapStockUniverseToSearchItem(stock),
        score,
      });
    }
  }

  for (const stock of KR_STOCK_UNIVERSE) {
    const score = scoreMatch(
      lowerQuery,
      stock.code,
      stock.name,
      stock.englishName,
    );
    if (score > 0) {
      scoredLocal.push({
        item: mapStockUniverseToSearchItem(stock),
        score,
      });
    }
  }

  let isStale = false;
  let updatedAt = Date.now();
  let hasExternalFailure = false;
  let hasCacheHit = false;
  let hasCacheMiss = false;

  if (upbitMarketsOutcome.status === "fulfilled") {
    const marketsRes = upbitMarketsOutcome.value;
    if (marketsRes.isStale) {
      isStale = true;
    } else if (marketsRes.updatedAt < requestStartedAt) {
      hasCacheHit = true;
    } else {
      hasCacheMiss = true;
    }
    updatedAt = Math.min(updatedAt, marketsRes.updatedAt);

    for (const market of marketsRes.data) {
      const searchItem = mapUpbitMarketToSearchItem(market);
      const score = scoreMatch(
        lowerQuery,
        searchItem.code,
        searchItem.name,
        searchItem.englishName,
      );
      if (score > 0) {
        scoredLocal.push({ item: searchItem, score });
      }
    }
  } else {
    hasExternalFailure = true;
    console.warn(
      "[market-search] Failed to load Upbit KRW market list:",
      upbitMarketsOutcome.reason,
    );

    // Fall back to curated crypto seed names when Upbit market cache is unavailable.
    for (const [code, seed] of Object.entries(CRYPTO_SEED_NAMES)) {
      const score = scoreMatch(lowerQuery, code, seed.name, seed.englishName);
      if (score > 0) {
        scoredLocal.push({
          item: {
            symbol: toCanonicalSymbol(ASSET_CLASS.CRYPTO, code),
            code,
            name: seed.name,
            englishName: seed.englishName,
            assetClass: ASSET_CLASS.CRYPTO,
            currency: CURRENCY.KRW,
            exchange: "Upbit",
          },
          score,
        });
      }
    }
  }

  scoredLocal.sort((a, b) => b.score - a.score);

  const dedupedBySymbol = new Map<string, SearchResultItem>();
  for (const entry of scoredLocal) {
    if (!dedupedBySymbol.has(entry.item.symbol)) {
      dedupedBySymbol.set(entry.item.symbol, entry.item);
    }
    if (dedupedBySymbol.size >= MAX_SEARCH_RESULTS) {
      break;
    }
  }

  if (externalSearchOutcome.status === "fulfilled") {
    const extValue = externalSearchOutcome.value;
    if (extValue !== null) {
      if (extValue.isStale) {
        isStale = true;
      } else if (extValue.updatedAt < requestStartedAt) {
        hasCacheHit = true;
      } else {
        hasCacheMiss = true;
      }

      for (const item of extValue.data) {
        if (dedupedBySymbol.size >= MAX_SEARCH_RESULTS) {
          break;
        }
        if (!dedupedBySymbol.has(item.symbol)) {
          dedupedBySymbol.set(item.symbol, item);
        }
      }
    }
  } else {
    hasExternalFailure = true;
    console.warn(
      "[market-search] External stock search failed:",
      externalSearchOutcome.reason,
    );
  }

  const cacheHeader: "HIT" | "MISS" | "STALE" | "PARTIAL" = isStale
    ? "STALE"
    : hasExternalFailure
      ? "PARTIAL"
      : hasCacheMiss
        ? "MISS"
        : hasCacheHit
          ? "HIT"
          : "MISS";

  return {
    ok: true,
    payload: {
      results: Array.from(dedupedBySymbol.values()).slice(
        0,
        MAX_SEARCH_RESULTS,
      ),
      isStale,
      updatedAt,
    },
    cacheHeader,
  };
};
