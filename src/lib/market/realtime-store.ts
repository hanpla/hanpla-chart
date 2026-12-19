"use client";

import { create } from "zustand";

import { calculateKimchiPremium } from "../math/decimal";
import { CRYPTO_SEED_NAMES } from "./constants";
import { REALTIME_CONNECTION_STATUS } from "./realtime-types";
import type {
  RealtimeConnectionStatus,
  RealtimeOrderbookSnapshot,
  RealtimeTradeItem,
  UpbitTickerPatch,
} from "./realtime-types";
import {
  ASSET_CLASS,
  CURRENCY,
  MARKET_SESSION,
  toCanonicalSymbol,
} from "./schema";
import type { UnifiedQuote } from "./schema";

export const TRADE_RING_BUFFER_SIZE = 40;

export type HydrateSnapshotPayload = {
  quotes: UnifiedQuote[];
  binanceUsdtPrices?: Record<string, number>;
  usdKrwRate?: number | null;
};

export type RealtimeBatchUpdate = {
  upbitTicks?: Map<string, UpbitTickerPatch>;
  binancePrices?: Map<string, number>;
  orderbooks?: Map<string, RealtimeOrderbookSnapshot>;
  trades?: Map<string, RealtimeTradeItem[]>;
};

export type RealtimeQuoteState = {
  quotes: Record<string, UnifiedQuote>;
  binanceUsdtPrices: Record<string, number>;
  usdKrwRate: number | null;
  connectionStatus: RealtimeConnectionStatus;
  lastTickAt: number | null;
  orderbooks: Record<string, RealtimeOrderbookSnapshot>;
  trades: Record<string, RealtimeTradeItem[]>;
  hydrateSnapshot: (payload: HydrateSnapshotPayload) => void;
  setUsdKrwRate: (rate: number | null) => void;
  applyBatchUpdates: (batch: RealtimeBatchUpdate) => void;
  setConnectionStatus: (status: RealtimeConnectionStatus) => void;
  clearOrderbook: (symbol: string) => void;
  clearTrades: (symbol: string) => void;
};

const isPositiveFinite = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const computeKimchiPremiumValue = (
  upbitPrice: number,
  binancePrice: number | undefined,
  usdKrwRate: number | null,
): number | undefined => {
  if (!isPositiveFinite(binancePrice) || !isPositiveFinite(usdKrwRate)) {
    return undefined;
  }

  const result = calculateKimchiPremium(upbitPrice, binancePrice, usdKrwRate);
  return result ? result.premiumPercent : undefined;
};

const buildCryptoQuoteFromPatch = (
  patch: UpbitTickerPatch,
  binancePrice: number | undefined,
  usdKrwRate: number | null,
): UnifiedQuote => {
  const code = patch.code.toUpperCase();
  const seed = CRYPTO_SEED_NAMES[code];

  return {
    symbol: toCanonicalSymbol(ASSET_CLASS.CRYPTO, code),
    code,
    name: seed?.name ?? code,
    englishName: seed?.englishName ?? code,
    assetClass: ASSET_CLASS.CRYPTO,
    currency: CURRENCY.KRW,
    price: patch.price,
    prevClose: patch.prevClose,
    change: patch.change,
    changeRate: patch.changeRate,
    volume: patch.volume,
    turnover: patch.turnover,
    high: patch.high,
    low: patch.low,
    marketSession: MARKET_SESSION.ALWAYS,
    binanceUsdtPrice: binancePrice,
    kimchiPremium: computeKimchiPremiumValue(
      patch.price,
      binancePrice,
      usdKrwRate,
    ),
    updatedAt: patch.updatedAt,
    isStale: false,
  };
};

const mergeTradeRingBuffer = (
  existingTrades: readonly RealtimeTradeItem[] | undefined,
  incomingTrades: readonly RealtimeTradeItem[],
): RealtimeTradeItem[] => {
  const seenIds = new Set<string>();
  const merged: RealtimeTradeItem[] = [];

  for (const item of incomingTrades) {
    if (seenIds.has(item.id)) {
      continue;
    }
    seenIds.add(item.id);
    merged.push(item);
    if (merged.length >= TRADE_RING_BUFFER_SIZE) {
      return merged;
    }
  }

  if (existingTrades) {
    for (const item of existingTrades) {
      if (seenIds.has(item.id)) {
        continue;
      }
      seenIds.add(item.id);
      merged.push(item);
      if (merged.length >= TRADE_RING_BUFFER_SIZE) {
        return merged;
      }
    }
  }

  return merged;
};

export const useRealtimeQuoteStore = create<RealtimeQuoteState>((set) => ({
  quotes: {},
  binanceUsdtPrices: {},
  usdKrwRate: null,
  connectionStatus: REALTIME_CONNECTION_STATUS.IDLE,
  lastTickAt: null,
  orderbooks: {},
  trades: {},

  hydrateSnapshot: (payload) => {
    set((state) => {
      const nextUsdKrwRate = isPositiveFinite(payload.usdKrwRate)
        ? payload.usdKrwRate
        : state.usdKrwRate;

      let nextBinanceUsdtPrices = state.binanceUsdtPrices;
      if (payload.binanceUsdtPrices) {
        for (const [rawCode, price] of Object.entries(
          payload.binanceUsdtPrices,
        )) {
          const code = rawCode.toUpperCase();
          if (!isPositiveFinite(price) || nextBinanceUsdtPrices[code] === price) {
            continue;
          }
          if (nextBinanceUsdtPrices === state.binanceUsdtPrices) {
            nextBinanceUsdtPrices = { ...state.binanceUsdtPrices };
          }
          nextBinanceUsdtPrices[code] = price;
        }
      }

      const nextQuotes = { ...state.quotes };
      const touchedSymbols = new Set<string>();

      for (const incoming of payload.quotes) {
        touchedSymbols.add(incoming.symbol);
        const existing = nextQuotes[incoming.symbol];

        if (
          incoming.assetClass === ASSET_CLASS.CRYPTO &&
          isPositiveFinite(incoming.binanceUsdtPrice) &&
          nextBinanceUsdtPrices[incoming.code] !== incoming.binanceUsdtPrice &&
          payload.binanceUsdtPrices?.[incoming.code] === undefined
        ) {
          if (nextBinanceUsdtPrices === state.binanceUsdtPrices) {
            nextBinanceUsdtPrices = { ...state.binanceUsdtPrices };
          }
          nextBinanceUsdtPrices[incoming.code] = incoming.binanceUsdtPrice;
        }

        if (
          existing &&
          existing.assetClass === ASSET_CLASS.CRYPTO &&
          existing.updatedAt > incoming.updatedAt
        ) {
          const binancePrice =
            nextBinanceUsdtPrices[existing.code] ?? existing.binanceUsdtPrice;
          const kimchiPremium = computeKimchiPremiumValue(
            existing.price,
            binancePrice,
            nextUsdKrwRate,
          );

          if (
            existing.name !== incoming.name ||
            existing.englishName !== incoming.englishName ||
            existing.binanceUsdtPrice !== binancePrice ||
            existing.kimchiPremium !== kimchiPremium
          ) {
            nextQuotes[incoming.symbol] = {
              ...existing,
              name: incoming.name,
              englishName: incoming.englishName,
              binanceUsdtPrice: binancePrice,
              kimchiPremium,
            };
          }
          continue;
        }

        if (incoming.assetClass === ASSET_CLASS.CRYPTO) {
          const binancePrice =
            nextBinanceUsdtPrices[incoming.code] ?? incoming.binanceUsdtPrice;
          const kimchiPremium =
            computeKimchiPremiumValue(
              incoming.price,
              binancePrice,
              nextUsdKrwRate,
            ) ?? incoming.kimchiPremium;

          nextQuotes[incoming.symbol] = {
            ...incoming,
            binanceUsdtPrice: binancePrice,
            kimchiPremium,
          };
        } else {
          nextQuotes[incoming.symbol] = incoming;
        }
      }

      const shouldRecalculateRemaining =
        nextUsdKrwRate !== state.usdKrwRate ||
        nextBinanceUsdtPrices !== state.binanceUsdtPrices;

      if (shouldRecalculateRemaining) {
        for (const [symbol, quote] of Object.entries(nextQuotes)) {
          if (
            touchedSymbols.has(symbol) ||
            quote.assetClass !== ASSET_CLASS.CRYPTO
          ) {
            continue;
          }

          const binancePrice =
            nextBinanceUsdtPrices[quote.code] ?? quote.binanceUsdtPrice;
          const kimchiPremium = computeKimchiPremiumValue(
            quote.price,
            binancePrice,
            nextUsdKrwRate,
          );

          if (
            quote.binanceUsdtPrice !== binancePrice ||
            quote.kimchiPremium !== kimchiPremium
          ) {
            nextQuotes[symbol] = {
              ...quote,
              binanceUsdtPrice: binancePrice,
              kimchiPremium,
            };
          }
        }
      }

      return {
        quotes: nextQuotes,
        binanceUsdtPrices: nextBinanceUsdtPrices,
        usdKrwRate: nextUsdKrwRate,
      };
    });
  },

  setUsdKrwRate: (rate) => {
    const nextRate = isPositiveFinite(rate) ? rate : null;

    set((state) => {
      if (state.usdKrwRate === nextRate) {
        return state;
      }

      let nextQuotes = state.quotes;

      for (const [symbol, quote] of Object.entries(state.quotes)) {
        if (quote.assetClass !== ASSET_CLASS.CRYPTO) {
          continue;
        }

        const binancePrice =
          state.binanceUsdtPrices[quote.code] ?? quote.binanceUsdtPrice;
        const nextKimchiPremium = computeKimchiPremiumValue(
          quote.price,
          binancePrice,
          nextRate,
        );

        if (quote.kimchiPremium !== nextKimchiPremium) {
          if (nextQuotes === state.quotes) {
            nextQuotes = { ...state.quotes };
          }
          nextQuotes[symbol] = {
            ...quote,
            kimchiPremium: nextKimchiPremium,
          };
        }
      }

      return nextQuotes === state.quotes
        ? { usdKrwRate: nextRate }
        : { usdKrwRate: nextRate, quotes: nextQuotes };
    });
  },

  applyBatchUpdates: (batch) => {
    const hasUpbitTicks = Boolean(batch.upbitTicks && batch.upbitTicks.size > 0);
    const hasBinancePrices = Boolean(
      batch.binancePrices && batch.binancePrices.size > 0,
    );
    const hasOrderbooks = Boolean(batch.orderbooks && batch.orderbooks.size > 0);
    const hasTrades = Boolean(batch.trades && batch.trades.size > 0);

    if (!hasUpbitTicks && !hasBinancePrices && !hasOrderbooks && !hasTrades) {
      return;
    }

    set((state) => {
      let nextBinancePrices = state.binanceUsdtPrices;
      const changedBinanceCodes = new Set<string>();

      if (batch.binancePrices && batch.binancePrices.size > 0) {
        for (const [rawCode, price] of batch.binancePrices) {
          const code = rawCode.toUpperCase();
          if (!isPositiveFinite(price) || nextBinancePrices[code] === price) {
            continue;
          }
          if (nextBinancePrices === state.binanceUsdtPrices) {
            nextBinancePrices = { ...state.binanceUsdtPrices };
          }
          nextBinancePrices[code] = price;
          changedBinanceCodes.add(code);
        }
      }

      let nextQuotes = state.quotes;
      const touchedCryptoSymbols = new Set<string>();
      let latestTickAt = state.lastTickAt;

      if (batch.upbitTicks && batch.upbitTicks.size > 0) {
        for (const [rawCode, patch] of batch.upbitTicks) {
          const code = (patch.code || rawCode).toUpperCase();
          const symbol = toCanonicalSymbol(ASSET_CLASS.CRYPTO, code);
          const existing = nextQuotes[symbol];

          if (existing && patch.updatedAt < existing.updatedAt) {
            continue;
          }

          const binancePrice =
            nextBinancePrices[code] ?? existing?.binanceUsdtPrice;
          const kimchiPremium = computeKimchiPremiumValue(
            patch.price,
            binancePrice,
            state.usdKrwRate,
          );

          if (nextQuotes === state.quotes) {
            nextQuotes = { ...state.quotes };
          }

          if (existing) {
            nextQuotes[symbol] = {
              ...existing,
              price: patch.price,
              prevClose: patch.prevClose,
              change: patch.change,
              changeRate: patch.changeRate,
              volume: patch.volume,
              turnover: patch.turnover,
              high: patch.high,
              low: patch.low,
              binanceUsdtPrice: binancePrice,
              kimchiPremium,
              updatedAt: patch.updatedAt,
              isStale: false,
            };
          } else {
            nextQuotes[symbol] = buildCryptoQuoteFromPatch(
              patch,
              binancePrice,
              state.usdKrwRate,
            );
          }

          touchedCryptoSymbols.add(symbol);
          latestTickAt = Math.max(latestTickAt ?? 0, patch.updatedAt);
        }
      }

      for (const code of changedBinanceCodes) {
        const symbol = toCanonicalSymbol(ASSET_CLASS.CRYPTO, code);
        if (touchedCryptoSymbols.has(symbol)) {
          continue;
        }

        const existing = nextQuotes[symbol];
        if (!existing || existing.assetClass !== ASSET_CLASS.CRYPTO) {
          continue;
        }

        const binancePrice = nextBinancePrices[code];
        const nextKimchiPremium = computeKimchiPremiumValue(
          existing.price,
          binancePrice,
          state.usdKrwRate,
        );

        if (
          existing.binanceUsdtPrice !== binancePrice ||
          existing.kimchiPremium !== nextKimchiPremium
        ) {
          if (nextQuotes === state.quotes) {
            nextQuotes = { ...state.quotes };
          }
          nextQuotes[symbol] = {
            ...existing,
            binanceUsdtPrice: binancePrice,
            kimchiPremium: nextKimchiPremium,
          };
        }
      }

      let nextOrderbooks = state.orderbooks;
      if (batch.orderbooks && batch.orderbooks.size > 0) {
        for (const [symbol, snapshot] of batch.orderbooks) {
          const existing = nextOrderbooks[symbol];
          if (existing && snapshot.updatedAt < existing.updatedAt) {
            continue;
          }
          if (nextOrderbooks === state.orderbooks) {
            nextOrderbooks = { ...state.orderbooks };
          }
          nextOrderbooks[symbol] = snapshot;
          latestTickAt = Math.max(latestTickAt ?? 0, snapshot.updatedAt);
        }
      }

      let nextTrades = state.trades;
      if (batch.trades && batch.trades.size > 0) {
        for (const [symbol, incoming] of batch.trades) {
          if (incoming.length === 0) {
            continue;
          }
          if (nextTrades === state.trades) {
            nextTrades = { ...state.trades };
          }
          nextTrades[symbol] = mergeTradeRingBuffer(
            nextTrades[symbol],
            incoming,
          );
          const newestTradeTimestamp = incoming[0]?.timestamp;
          if (typeof newestTradeTimestamp === "number") {
            latestTickAt = Math.max(latestTickAt ?? 0, newestTradeTimestamp);
          }
        }
      }

      const patchState: Partial<RealtimeQuoteState> = {};
      if (nextQuotes !== state.quotes) {
        patchState.quotes = nextQuotes;
      }
      if (nextBinancePrices !== state.binanceUsdtPrices) {
        patchState.binanceUsdtPrices = nextBinancePrices;
      }
      if (nextOrderbooks !== state.orderbooks) {
        patchState.orderbooks = nextOrderbooks;
      }
      if (nextTrades !== state.trades) {
        patchState.trades = nextTrades;
      }
      if (latestTickAt !== state.lastTickAt) {
        patchState.lastTickAt = latestTickAt;
      }

      return Object.keys(patchState).length > 0 ? patchState : state;
    });
  },

  setConnectionStatus: (status) => {
    set((state) =>
      state.connectionStatus === status ? state : { connectionStatus: status },
    );
  },

  clearOrderbook: (symbol) => {
    set((state) => {
      if (!Object.prototype.hasOwnProperty.call(state.orderbooks, symbol)) {
        return state;
      }
      const nextOrderbooks = { ...state.orderbooks };
      delete nextOrderbooks[symbol];
      return { orderbooks: nextOrderbooks };
    });
  },

  clearTrades: (symbol) => {
    set((state) => {
      if (!Object.prototype.hasOwnProperty.call(state.trades, symbol)) {
        return state;
      }
      const nextTrades = { ...state.trades };
      delete nextTrades[symbol];
      return { trades: nextTrades };
    });
  },
}));
