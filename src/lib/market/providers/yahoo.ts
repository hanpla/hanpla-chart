import "server-only";

import Big from "big.js";
import YahooFinance from "yahoo-finance2";
import type { ChartOptions } from "yahoo-finance2/modules/chart";
import type { Quote } from "yahoo-finance2/modules/quote";

import { serverCache } from "../../cache/server-ttl-cache";
import {
  calculateChange,
  calculateChangeRate,
  calculateNormalizedReturn,
} from "../../math/decimal";
import {
  findStockUniverseItem,
  resolveYahooSymbol,
} from "../constants";
import type { StockUniverseItem } from "../constants";
import {
  ASSET_CLASS,
  CANDLE_INTERVAL,
  CURRENCY,
  MARKET_SESSION,
  parseCanonicalSymbol,
  toCanonicalSymbol,
} from "../schema";
import type {
  AssetSummary,
  CandleInterval,
  CandlePoint,
  MarketSession,
  PeriodReturns,
  SearchResultItem,
  UnifiedQuote,
} from "../schema";
import type { StockDataProvider } from "./stock-provider";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const QUOTES_TTL_MS = 30_000;
const SUMMARY_TTL_MS = 60_000;
const INTRADAY_CANDLES_TTL_MS = 60_000;
const DAILY_CANDLES_TTL_MS = 5 * 60_000;
const SEARCH_TTL_MS = 2 * 60_000;
const RESOLVED_SYMBOL_TTL_MS = 6 * 60 * 60_000;
const QUOTE_BATCH_SIZE = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

type YahooChartInterval = NonNullable<ChartOptions["interval"]>;

const mapMarketStateToSession = (
  marketState: Quote["marketState"] | undefined,
): MarketSession => {
  switch (marketState) {
    case "REGULAR":
      return MARKET_SESSION.OPEN;
    case "PRE":
    case "PREPRE":
      return MARKET_SESSION.PRE;
    case "POST":
    case "POSTPOST":
      return MARKET_SESSION.POST;
    case "CLOSED":
    default:
      return MARKET_SESSION.CLOSED;
  }
};

const toUnifiedStockQuote = (
  quote: Quote,
  universeItem?: StockUniverseItem,
  canonicalFallback?: string,
): UnifiedQuote => {
  const parsedFallback = canonicalFallback
    ? parseCanonicalSymbol(canonicalFallback)
    : null;

  const isKrSymbol =
    universeItem?.assetClass === ASSET_CLASS.KR_STOCK ||
    parsedFallback?.assetClass === ASSET_CLASS.KR_STOCK ||
    quote.symbol.endsWith(".KS") ||
    quote.symbol.endsWith(".KQ");

  const code =
    universeItem?.code ??
    parsedFallback?.code ??
    (quote.symbol.endsWith(".KS") || quote.symbol.endsWith(".KQ")
      ? quote.symbol.slice(0, -3)
      : quote.symbol);

  const assetClass = isKrSymbol ? ASSET_CLASS.KR_STOCK : ASSET_CLASS.US_STOCK;
  const currency = isKrSymbol ? CURRENCY.KRW : CURRENCY.USD;
  const symbol =
    universeItem?.symbol ??
    parsedFallback?.symbol ??
    toCanonicalSymbol(assetClass, code);

  const price =
    quote.regularMarketPrice ??
    quote.postMarketPrice ??
    quote.preMarketPrice ??
    0;
  const prevClose = quote.regularMarketPreviousClose ?? price;
  const change =
    calculateChange(price, prevClose) ?? quote.regularMarketChange ?? 0;
  const changeRate =
    calculateChangeRate(price, prevClose) ??
    (typeof quote.regularMarketChangePercent === "number"
      ? new Big(quote.regularMarketChangePercent)
          .round(2, Big.roundHalfUp)
          .toNumber()
      : 0);

  const volume = quote.regularMarketVolume ?? quote.volume ?? 0;
  const turnover =
    Number.isFinite(volume) && Number.isFinite(price) && volume > 0 && price > 0
      ? new Big(volume).times(price).toNumber()
      : 0;

  return {
    symbol,
    code,
    name: universeItem?.name ?? quote.shortName ?? quote.longName ?? code,
    englishName:
      universeItem?.englishName ?? quote.longName ?? quote.shortName ?? code,
    assetClass,
    currency,
    price,
    prevClose,
    change,
    changeRate,
    volume,
    turnover,
    marketCap:
      typeof quote.marketCap === "number" &&
      Number.isFinite(quote.marketCap) &&
      quote.marketCap > 0
        ? quote.marketCap
        : undefined,
    high: quote.regularMarketDayHigh ?? quote.dayHigh ?? price,
    low: quote.regularMarketDayLow ?? quote.dayLow ?? price,
    marketSession: mapMarketStateToSession(quote.marketState),
    updatedAt: quote.regularMarketTime
      ? quote.regularMarketTime.getTime()
      : Date.now(),
  };
};

const mapIntervalToYahoo = (interval: CandleInterval): YahooChartInterval => {
  switch (interval) {
    case CANDLE_INTERVAL.M15:
      return "15m";
    case CANDLE_INTERVAL.H1:
      return "1h";
    case CANDLE_INTERVAL.D1:
      return "1d";
    case CANDLE_INTERVAL.W1:
      return "1wk";
    case CANDLE_INTERVAL.MO1:
      return "1mo";
    default:
      throw new Error(`Unsupported stock candle interval: ${interval}`);
  }
};

const computePeriod1Date = (
  interval: CandleInterval,
  limit: number,
  period2: Date,
): Date => {
  const endMs = period2.getTime();
  let lookbackDays: number;

  switch (interval) {
    case CANDLE_INTERVAL.M15:
      // Yahoo Finance restricts intraday 15m history to ~60 days.
      lookbackDays = Math.min(55, Math.max(7, Math.ceil(limit / 20)));
      break;
    case CANDLE_INTERVAL.H1:
      lookbackDays = Math.min(700, Math.max(30, Math.ceil(limit / 5)));
      break;
    case CANDLE_INTERVAL.D1:
      lookbackDays = Math.max(365, Math.ceil(limit * 1.6));
      break;
    case CANDLE_INTERVAL.W1:
      lookbackDays = Math.max(365 * 3, limit * 8);
      break;
    case CANDLE_INTERVAL.MO1:
      lookbackDays = Math.max(365 * 10, limit * 32);
      break;
    default:
      lookbackDays = 365;
  }

  return new Date(endMs - lookbackDays * DAY_MS);
};

const findBaseCloseOnOrBefore = (
  candles: readonly { timeMs: number; close: number }[],
  targetMs: number,
): number | null => {
  if (candles.length === 0) {
    return null;
  }

  let candidate: number | null = null;
  for (const candle of candles) {
    if (candle.timeMs <= targetMs) {
      candidate = candle.close;
    } else {
      break;
    }
  }

  return candidate ?? candles[0]?.close ?? null;
};

const computePeriodReturns = (
  candles: readonly { timeMs: number; close: number }[],
  latestPrice: number,
): PeriodReturns => {
  if (candles.length === 0 || !Number.isFinite(latestPrice) || latestPrice <= 0) {
    return { w1: null, m1: null, m3: null, ytd: null, y1: null };
  }

  const now = new Date();
  const w1Target = now.getTime() - 7 * DAY_MS;

  const m1Date = new Date(now);
  m1Date.setMonth(m1Date.getMonth() - 1);

  const m3Date = new Date(now);
  m3Date.setMonth(m3Date.getMonth() - 3);

  const ytdBoundary = new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).getTime() - 1;

  const y1Date = new Date(now);
  y1Date.setFullYear(y1Date.getFullYear() - 1);

  const w1Base = findBaseCloseOnOrBefore(candles, w1Target);
  const m1Base = findBaseCloseOnOrBefore(candles, m1Date.getTime());
  const m3Base = findBaseCloseOnOrBefore(candles, m3Date.getTime());
  const ytdBase = findBaseCloseOnOrBefore(candles, ytdBoundary);
  const y1Base = findBaseCloseOnOrBefore(candles, y1Date.getTime());

  return {
    w1: w1Base !== null ? calculateNormalizedReturn(latestPrice, w1Base) : null,
    m1: m1Base !== null ? calculateNormalizedReturn(latestPrice, m1Base) : null,
    m3: m3Base !== null ? calculateNormalizedReturn(latestPrice, m3Base) : null,
    ytd:
      ytdBase !== null ? calculateNormalizedReturn(latestPrice, ytdBase) : null,
    y1: y1Base !== null ? calculateNormalizedReturn(latestPrice, y1Base) : null,
  };
};

const getResolvedSymbolCacheKey = (normalizedSymbol: string): string =>
  `yahoo:resolved-symbol:${normalizedSymbol}`;

const getCandidateYahooSymbols = (canonicalSymbol: string): {
  normalizedSymbol: string;
  candidates: string[];
} => {
  const parsed = parseCanonicalSymbol(canonicalSymbol);
  const normalizedSymbol = parsed?.symbol ?? canonicalSymbol.trim().toUpperCase();
  const universeItem = findStockUniverseItem(normalizedSymbol);

  if (universeItem) {
    return { normalizedSymbol, candidates: [universeItem.yahooSymbol] };
  }

  if (parsed?.assetClass === ASSET_CLASS.KR_STOCK) {
    return {
      normalizedSymbol,
      candidates: [`${parsed.code}.KS`, `${parsed.code}.KQ`],
    };
  }

  const resolved = resolveYahooSymbol(normalizedSymbol);
  if (!resolved) {
    throw new Error(
      `Cannot resolve Yahoo symbol for canonical symbol: ${canonicalSymbol}`,
    );
  }

  return { normalizedSymbol, candidates: [resolved] };
};

const hasUsableQuoteData = (quote: Quote | undefined): quote is Quote =>
  Boolean(
    quote &&
      (typeof quote.regularMarketPrice === "number" ||
        typeof quote.regularMarketPreviousClose === "number"),
  );

const resolveEffectiveYahooSymbol = async (
  normalizedSymbol: string,
  candidates: readonly string[],
): Promise<string> => {
  if (candidates.length === 1) {
    return candidates[0];
  }

  const result = await serverCache.getOrFetch(
    getResolvedSymbolCacheKey(normalizedSymbol),
    async (): Promise<string> => {
      for (const candidate of candidates) {
        try {
          const probeQuote: Quote | undefined =
            await yahooFinance.quote(candidate);
          if (hasUsableQuoteData(probeQuote)) {
            return candidate;
          }
        } catch (error: unknown) {
          console.warn(
            `[yahoo] Symbol probe failed for ${candidate}:`,
            error,
          );
        }
      }

      throw new Error(
        `Unable to resolve Yahoo symbol for ${normalizedSymbol} (tried ${candidates.join(", ")})`,
      );
    },
    { ttlMs: RESOLVED_SYMBOL_TTL_MS },
  );

  return result.data;
};

const fetchYahooChartBars = async (
  yahooSymbol: string,
  yahooInterval: YahooChartInterval,
  interval: CandleInterval,
  limit: number,
  toSeconds?: number,
): Promise<CandlePoint[]> => {
  const period2 =
    toSeconds !== undefined && Number.isFinite(toSeconds)
      ? new Date(toSeconds * 1000)
      : new Date();
  const period1 = computePeriod1Date(interval, limit, period2);

  const chartResult = await yahooFinance.chart(yahooSymbol, {
    period1,
    period2,
    interval: yahooInterval,
  });

  const byTime = new Map<number, CandlePoint>();
  for (const bar of chartResult.quotes) {
    if (
      bar.open === null ||
      bar.high === null ||
      bar.low === null ||
      bar.close === null ||
      !Number.isFinite(bar.open) ||
      !Number.isFinite(bar.high) ||
      !Number.isFinite(bar.low) ||
      !Number.isFinite(bar.close)
    ) {
      continue;
    }

    const time = Math.floor(bar.date.getTime() / 1000);
    if (toSeconds !== undefined && time >= toSeconds) {
      continue;
    }

    byTime.set(time, {
      time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume:
        typeof bar.volume === "number" && Number.isFinite(bar.volume)
          ? bar.volume
          : 0,
    });
  }

  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  return sorted.length > limit ? sorted.slice(-limit) : sorted;
};

export const yahooStockProvider: StockDataProvider = {
  getQuotes: async (items) => {
    if (items.length === 0) {
      return { data: [], isStale: false, updatedAt: Date.now() };
    }

    const sortedSymbols = items.map((item) => item.yahooSymbol).sort();
    const cacheKey = `yahoo:quotes:${sortedSymbols.join(",")}`;

    const result = await serverCache.getOrFetch(
      cacheKey,
      async (): Promise<UnifiedQuote[]> => {
        const byYahooSymbol = new Map(
          items.map((item) => [item.yahooSymbol.toUpperCase(), item]),
        );

        const chunks: string[][] = [];
        for (let i = 0; i < items.length; i += QUOTE_BATCH_SIZE) {
          chunks.push(
            items.slice(i, i + QUOTE_BATCH_SIZE).map((item) => item.yahooSymbol),
          );
        }

        const settled = await Promise.allSettled(
          chunks.map((chunk) => yahooFinance.quote(chunk)),
        );

        const collectedQuotes: Quote[] = [];
        for (const outcome of settled) {
          if (outcome.status === "fulfilled") {
            collectedQuotes.push(...outcome.value);
          } else {
            console.warn("[yahoo] Batch quote request failed:", outcome.reason);
          }
        }

        if (collectedQuotes.length === 0) {
          throw new Error("Yahoo Finance failed to return any stock quotes.");
        }

        const quoteMap = new Map<string, UnifiedQuote>();
        for (const rawQuote of collectedQuotes) {
          const upperYahoo = rawQuote.symbol.toUpperCase();
          const item = byYahooSymbol.get(upperYahoo);
          const unified = toUnifiedStockQuote(rawQuote, item);
          quoteMap.set(unified.symbol, unified);
        }

        const ordered: UnifiedQuote[] = [];
        for (const item of items) {
          const match = quoteMap.get(item.symbol);
          if (match) {
            ordered.push(match);
          }
        }
        return ordered;
      },
      { ttlMs: QUOTES_TTL_MS },
    );

    return {
      data: result.data,
      isStale: result.isStale,
      updatedAt: result.updatedAt,
    };
  },

  getSummary: async (canonicalSymbol) => {
    const { normalizedSymbol, candidates } =
      getCandidateYahooSymbols(canonicalSymbol);

    const result = await serverCache.getOrFetch(
      `yahoo:summary:${normalizedSymbol}`,
      async (): Promise<AssetSummary> => {
        const yahooSymbol = await resolveEffectiveYahooSymbol(
          normalizedSymbol,
          candidates,
        );
        const universeItem = findStockUniverseItem(normalizedSymbol);
        const now = new Date();
        const period1 = new Date(now.getTime() - 380 * DAY_MS);

        const [rawQuoteResult, chartOutcome] = await Promise.all([
          yahooFinance.quote(yahooSymbol),
          yahooFinance
            .chart(yahooSymbol, {
              period1,
              period2: now,
              interval: "1d",
            })
            .catch((error: unknown) => {
              console.warn(
                `[yahoo] Failed to load 1Y daily chart for summary (${yahooSymbol}):`,
                error,
              );
              return null;
            }),
        ]);

        const rawQuote: Quote | undefined = rawQuoteResult;
        if (!rawQuote) {
          throw new Error(
            `Yahoo Finance quote not found for ${yahooSymbol}`,
          );
        }

        const unifiedQuote = toUnifiedStockQuote(
          rawQuote,
          universeItem,
          normalizedSymbol,
        );

        let periodReturns: PeriodReturns | undefined;
        if (chartOutcome && chartOutcome.quotes.length > 0) {
          const validDaily = chartOutcome.quotes
            .filter(
              (point): point is typeof point & { close: number } =>
                typeof point.close === "number" &&
                Number.isFinite(point.close) &&
                point.close > 0,
            )
            .map((point) => ({
              timeMs: point.date.getTime(),
              close: point.close,
            }))
            .sort((a, b) => a.timeMs - b.timeMs);

          periodReturns = computePeriodReturns(validDaily, unifiedQuote.price);
        }

        const dividendYield =
          "dividendYield" in rawQuote &&
          typeof rawQuote.dividendYield === "number"
            ? rawQuote.dividendYield
            : undefined;

        return {
          quote: unifiedQuote,
          marketCap:
            typeof rawQuote.marketCap === "number"
              ? rawQuote.marketCap
              : undefined,
          fiftyTwoWeekHigh:
            typeof rawQuote.fiftyTwoWeekHigh === "number"
              ? rawQuote.fiftyTwoWeekHigh
              : undefined,
          fiftyTwoWeekLow:
            typeof rawQuote.fiftyTwoWeekLow === "number"
              ? rawQuote.fiftyTwoWeekLow
              : undefined,
          openPrice:
            typeof rawQuote.regularMarketOpen === "number"
              ? rawQuote.regularMarketOpen
              : undefined,
          trailingPE:
            typeof rawQuote.trailingPE === "number"
              ? rawQuote.trailingPE
              : undefined,
          dividendYield,
          exchangeName: rawQuote.fullExchangeName ?? rawQuote.exchange,
          timezone: rawQuote.exchangeTimezoneName,
          periodReturns,
        };
      },
      { ttlMs: SUMMARY_TTL_MS },
    );

    return {
      data: result.data,
      isStale: result.isStale,
      updatedAt: result.updatedAt,
    };
  },

  getCandles: async (canonicalSymbol, interval, limit = 200, toSeconds) => {
    const { normalizedSymbol, candidates } =
      getCandidateYahooSymbols(canonicalSymbol);
    const yahooInterval = mapIntervalToYahoo(interval);
    const safeLimit = Math.max(1, Math.min(limit, 1000));

    const isIntraday =
      interval === CANDLE_INTERVAL.M15 || interval === CANDLE_INTERVAL.H1;
    const ttlMs = isIntraday ? INTRADAY_CANDLES_TTL_MS : DAILY_CANDLES_TTL_MS;
    const cacheKey = `yahoo:candles:${normalizedSymbol}:${interval}:${safeLimit}:${toSeconds ?? "latest"}`;

    const result = await serverCache.getOrFetch(
      cacheKey,
      async (): Promise<CandlePoint[]> => {
        const primarySymbol = await resolveEffectiveYahooSymbol(
          normalizedSymbol,
          candidates,
        );

        let primaryError: unknown = null;
        try {
          const primaryBars = await fetchYahooChartBars(
            primarySymbol,
            yahooInterval,
            interval,
            safeLimit,
            toSeconds,
          );
          if (primaryBars.length > 0 || candidates.length <= 1) {
            return primaryBars;
          }
        } catch (error: unknown) {
          if (candidates.length <= 1) {
            throw error;
          }
          primaryError = error;
          console.warn(
            `[yahoo] Candle fetch failed for ${primarySymbol}; trying fallback suffix.`,
            error,
          );
        }

        const fallbackSymbol = candidates.find(
          (candidate) => candidate !== primarySymbol,
        );
        if (!fallbackSymbol) {
          if (primaryError !== null) {
            throw primaryError;
          }
          return [];
        }

        const fallbackBars = await fetchYahooChartBars(
          fallbackSymbol,
          yahooInterval,
          interval,
          safeLimit,
          toSeconds,
        );
        if (fallbackBars.length > 0) {
          serverCache.invalidate(getResolvedSymbolCacheKey(normalizedSymbol));
          await serverCache.getOrFetch(
            getResolvedSymbolCacheKey(normalizedSymbol),
            async () => fallbackSymbol,
            { ttlMs: RESOLVED_SYMBOL_TTL_MS },
          );
        }

        return fallbackBars;
      },
      { ttlMs },
    );

    return {
      data: result.data,
      isStale: result.isStale,
      updatedAt: result.updatedAt,
    };
  },

  search: async (query) => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      return { data: [], isStale: false, updatedAt: Date.now() };
    }

    const result = await serverCache.getOrFetch(
      `yahoo:search:${trimmed.toLowerCase()}`,
      async (): Promise<SearchResultItem[]> => {
        const searchResult = await yahooFinance.search(trimmed, {
          quotesCount: 15,
          newsCount: 0,
        });

        const seen = new Set<string>();
        const items: SearchResultItem[] = [];

        for (const rawItem of searchResult.quotes) {
          if (!("isYahooFinance" in rawItem) || !rawItem.isYahooFinance) {
            continue;
          }
          if (
            !("quoteType" in rawItem) ||
            (rawItem.quoteType !== "EQUITY" && rawItem.quoteType !== "ETF")
          ) {
            continue;
          }

          const yahooSym = rawItem.symbol.toUpperCase();
          if (yahooSym.endsWith(".KS") || yahooSym.endsWith(".KQ")) {
            const krCode = yahooSym.slice(0, -3);
            const canonical = toCanonicalSymbol(ASSET_CLASS.KR_STOCK, krCode);
            if (!parseCanonicalSymbol(canonical) || seen.has(canonical)) {
              continue;
            }
            seen.add(canonical);

            const curated = findStockUniverseItem(canonical);
            const defaultName =
              rawItem.shortname ?? rawItem.longname ?? krCode;
            items.push({
              symbol: canonical,
              code: krCode,
              name: curated?.name ?? defaultName,
              englishName:
                curated?.englishName ??
                rawItem.longname ??
                rawItem.shortname ??
                krCode,
              assetClass: ASSET_CLASS.KR_STOCK,
              currency: CURRENCY.KRW,
              exchange: yahooSym.endsWith(".KQ") ? "KOSDAQ" : "KOSPI",
              yahooSymbol: yahooSym,
            });
            continue;
          }

          if (yahooSym.includes(".")) {
            continue;
          }

          const canonical = toCanonicalSymbol(ASSET_CLASS.US_STOCK, yahooSym);
          if (!parseCanonicalSymbol(canonical) || seen.has(canonical)) {
            continue;
          }
          seen.add(canonical);

          const curated = findStockUniverseItem(canonical);
          const defaultName =
            rawItem.shortname ?? rawItem.longname ?? yahooSym;
          items.push({
            symbol: canonical,
            code: yahooSym,
            name: curated?.name ?? defaultName,
            englishName:
              curated?.englishName ??
              rawItem.longname ??
              rawItem.shortname ??
              yahooSym,
            assetClass: ASSET_CLASS.US_STOCK,
            currency: CURRENCY.USD,
            exchange:
              curated?.exchange ?? rawItem.exchDisp ?? rawItem.exchange,
            yahooSymbol: yahooSym,
          });
        }

        return items;
      },
      { ttlMs: SEARCH_TTL_MS },
    );

    return {
      data: result.data,
      isStale: result.isStale,
      updatedAt: result.updatedAt,
    };
  },
};

export const defaultStockProvider: StockDataProvider = yahooStockProvider;
