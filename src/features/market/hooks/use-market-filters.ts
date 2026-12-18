"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { ASSET_CLASS, CURRENCY } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import {
  MARKET_TAB,
  marketTabSchema,
  STORAGE_KEYS,
} from "@/lib/preferences/schema";
import type { MarketTab } from "@/lib/preferences/schema";
import { readStoredJson, writeStoredJson } from "@/lib/preferences/storage";
import { useWatchlistStore } from "@/lib/preferences/watchlist-store";

import { MARKET_SORT_KEY, SORT_DIRECTION } from "../constants";
import type { MarketSortKey, SortDirection } from "../constants";
import { getKimchiPremiumDetails } from "../lib/kimchi-premium";

const tabListeners = new Set<() => void>();
let cachedMarketTab: MarketTab | null = null;

const subscribeMarketTab = (listener: () => void): (() => void) => {
  tabListeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.MARKET_TAB || event.key === null) {
      cachedMarketTab = readStoredJson(
        STORAGE_KEYS.MARKET_TAB,
        marketTabSchema,
        MARKET_TAB.ALL,
      );
      listener();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    tabListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
};

const getMarketTabSnapshot = (): MarketTab => {
  if (cachedMarketTab === null) {
    cachedMarketTab = readStoredJson(
      STORAGE_KEYS.MARKET_TAB,
      marketTabSchema,
      MARKET_TAB.ALL,
    );
  }
  return cachedMarketTab;
};

const getMarketTabServerSnapshot = (): MarketTab => MARKET_TAB.ALL;

const persistMarketTab = (nextTab: MarketTab): void => {
  cachedMarketTab = nextTab;
  writeStoredJson(STORAGE_KEYS.MARKET_TAB, nextTab);
  for (const listener of tabListeners) {
    listener();
  }
};

const normalizeNumericForSort = (
  value: number,
  currency: UnifiedQuote["currency"],
  usdKrwRate: number | null,
): number => {
  if (
    currency === CURRENCY.USD &&
    typeof usdKrwRate === "number" &&
    Number.isFinite(usdKrwRate) &&
    usdKrwRate > 0
  ) {
    return value * usdKrwRate;
  }
  return value;
};

const getSortMetricValue = (
  quote: UnifiedQuote,
  sortKey: MarketSortKey,
  usdKrwRate: number | null,
): number | null => {
  switch (sortKey) {
    case MARKET_SORT_KEY.PRICE:
      return normalizeNumericForSort(quote.price, quote.currency, usdKrwRate);
    case MARKET_SORT_KEY.CHANGE_RATE:
      return Number.isFinite(quote.changeRate) ? quote.changeRate : null;
    case MARKET_SORT_KEY.KIMCHI_PREMIUM:
      return getKimchiPremiumDetails(quote, usdKrwRate).premiumPercent;
    case MARKET_SORT_KEY.TURNOVER:
      return normalizeNumericForSort(
        quote.turnover,
        quote.currency,
        usdKrwRate,
      );
    case MARKET_SORT_KEY.DEFAULT:
      return null;
  }
};

export type MarketTabCounts = Record<MarketTab, number>;

export const useMarketFilters = (snapshotQuotes: readonly UnifiedQuote[]) => {
  const activeTab = useSyncExternalStore(
    subscribeMarketTab,
    getMarketTabSnapshot,
    getMarketTabServerSnapshot,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<MarketSortKey>(
    MARKET_SORT_KEY.DEFAULT,
  );
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    SORT_DIRECTION.DESC,
  );

  const watchlistSymbols = useWatchlistStore((state) => state.symbols);

  const handleTabChange = useCallback((nextTab: MarketTab) => {
    persistMarketTab(nextTab);
  }, []);

  const handleSortToggle = useCallback(
    (key: MarketSortKey) => {
      if (key === MARKET_SORT_KEY.DEFAULT) {
        setSortKey(MARKET_SORT_KEY.DEFAULT);
        setSortDirection(SORT_DIRECTION.DESC);
        return;
      }

      if (sortKey !== key) {
        setSortKey(key);
        setSortDirection(SORT_DIRECTION.DESC);
        return;
      }

      if (sortDirection === SORT_DIRECTION.DESC) {
        setSortDirection(SORT_DIRECTION.ASC);
        return;
      }

      setSortKey(MARKET_SORT_KEY.DEFAULT);
      setSortDirection(SORT_DIRECTION.DESC);
    },
    [sortKey, sortDirection],
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
  }, []);

  const tabCounts = useMemo<MarketTabCounts>(() => {
    const watchlistSet = new Set(watchlistSymbols);
    let watchlist = 0;
    let crypto = 0;
    let usStock = 0;
    let krStock = 0;

    for (const quote of snapshotQuotes) {
      if (watchlistSet.has(quote.symbol)) {
        watchlist += 1;
      }
      if (quote.assetClass === ASSET_CLASS.CRYPTO) {
        crypto += 1;
      } else if (quote.assetClass === ASSET_CLASS.US_STOCK) {
        usStock += 1;
      } else if (quote.assetClass === ASSET_CLASS.KR_STOCK) {
        krStock += 1;
      }
    }

    return {
      [MARKET_TAB.WATCHLIST]: watchlist,
      [MARKET_TAB.ALL]: snapshotQuotes.length,
      [MARKET_TAB.CRYPTO]: crypto,
      [MARKET_TAB.US_STOCK]: usStock,
      [MARKET_TAB.KR_STOCK]: krStock,
    };
  }, [snapshotQuotes, watchlistSymbols]);

  const filteredSymbols = useMemo(() => {
    const watchlistSet = new Set(watchlistSymbols);
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = snapshotQuotes.filter((quote) => {
      if (activeTab === MARKET_TAB.WATCHLIST) {
        if (!watchlistSet.has(quote.symbol)) {
          return false;
        }
      } else if (activeTab === MARKET_TAB.CRYPTO) {
        if (quote.assetClass !== ASSET_CLASS.CRYPTO) {
          return false;
        }
      } else if (activeTab === MARKET_TAB.US_STOCK) {
        if (quote.assetClass !== ASSET_CLASS.US_STOCK) {
          return false;
        }
      } else if (activeTab === MARKET_TAB.KR_STOCK) {
        if (quote.assetClass !== ASSET_CLASS.KR_STOCK) {
          return false;
        }
      }

      if (normalizedQuery.length === 0) {
        return true;
      }

      return (
        quote.code.toLowerCase().includes(normalizedQuery) ||
        quote.symbol.toLowerCase().includes(normalizedQuery) ||
        quote.name.toLowerCase().includes(normalizedQuery) ||
        quote.englishName.toLowerCase().includes(normalizedQuery)
      );
    });

    if (sortKey === MARKET_SORT_KEY.DEFAULT) {
      return filtered.map((quote) => quote.symbol);
    }

    // Read latest realtime prices imperatively only when sort/filter/snapshot changes
    // so WS ticks do not reorder rows under the user's cursor or re-render the table.
    const realtimeState = useRealtimeQuoteStore.getState();
    const latestQuotes = realtimeState.quotes;
    const latestUsdKrwRate = realtimeState.usdKrwRate;

    const sortable = filtered.map((snapshotQuote, index) => {
      const latestQuote = latestQuotes[snapshotQuote.symbol] ?? snapshotQuote;
      return {
        symbol: snapshotQuote.symbol,
        index,
        metric: getSortMetricValue(latestQuote, sortKey, latestUsdKrwRate),
      };
    });

    sortable.sort((a, b) => {
      if (a.metric === null && b.metric === null) {
        return a.index - b.index;
      }
      if (a.metric === null) {
        return 1;
      }
      if (b.metric === null) {
        return -1;
      }

      const diff =
        sortDirection === SORT_DIRECTION.DESC
          ? b.metric - a.metric
          : a.metric - b.metric;

      return diff !== 0 ? diff : a.index - b.index;
    });

    return sortable.map((item) => item.symbol);
  }, [
    snapshotQuotes,
    watchlistSymbols,
    activeTab,
    searchQuery,
    sortKey,
    sortDirection,
  ]);

  return {
    activeTab,
    searchQuery,
    sortKey,
    sortDirection,
    tabCounts,
    filteredSymbols,
    setActiveTab: handleTabChange,
    setSearchQuery,
    handleSortToggle,
    handleClearSearch,
  };
};
