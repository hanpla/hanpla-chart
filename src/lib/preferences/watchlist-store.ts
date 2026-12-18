"use client";

import { create } from "zustand";

import {
  MAX_RECENT_SEARCHES,
  recentSearchesSchema,
  STORAGE_KEYS,
  watchlistSchema,
} from "./schema";
import { readStoredJson, writeStoredJson } from "./storage";

export type WatchlistState = {
  symbols: string[];
  recentSearches: string[];
  isHydrated: boolean;
  hydrate: () => void;
  toggleSymbol: (symbol: string) => void;
  addSymbols: (newSymbols: string[]) => void;
  addRecentSearch: (symbol: string) => void;
  clearRecentSearches: () => void;
  hasSymbol: (symbol: string) => boolean;
};

const dedupePreserveOrder = (items: string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result;
};

export const useWatchlistStore = create<WatchlistState>((set, get) => ({
  symbols: [],
  recentSearches: [],
  isHydrated: false,
  hydrate: () => {
    const storedSymbols = dedupePreserveOrder(
      readStoredJson(STORAGE_KEYS.WATCHLIST, watchlistSchema, []),
    );
    const storedRecentSearches = dedupePreserveOrder(
      readStoredJson(STORAGE_KEYS.RECENT_SEARCHES, recentSearchesSchema, []),
    ).slice(0, MAX_RECENT_SEARCHES);

    set({
      symbols: storedSymbols,
      recentSearches: storedRecentSearches,
      isHydrated: true,
    });
  },
  toggleSymbol: (symbol) => {
    const trimmed = symbol.trim();
    if (trimmed.length === 0) {
      return;
    }

    const current = get().symbols;
    const nextSymbols = current.includes(trimmed)
      ? current.filter((item) => item !== trimmed)
      : [...current, trimmed];

    writeStoredJson(STORAGE_KEYS.WATCHLIST, nextSymbols);
    set({ symbols: nextSymbols });
  },
  addSymbols: (newSymbols) => {
    const nextSymbols = dedupePreserveOrder([...get().symbols, ...newSymbols]);
    writeStoredJson(STORAGE_KEYS.WATCHLIST, nextSymbols);
    set({ symbols: nextSymbols });
  },
  addRecentSearch: (symbol) => {
    const trimmed = symbol.trim();
    if (trimmed.length === 0) {
      return;
    }

    const nextRecent = [
      trimmed,
      ...get().recentSearches.filter((item) => item !== trimmed),
    ].slice(0, MAX_RECENT_SEARCHES);

    writeStoredJson(STORAGE_KEYS.RECENT_SEARCHES, nextRecent);
    set({ recentSearches: nextRecent });
  },
  clearRecentSearches: () => {
    writeStoredJson(STORAGE_KEYS.RECENT_SEARCHES, []);
    set({ recentSearches: [] });
  },
  hasSymbol: (symbol) => {
    return get().symbols.includes(symbol.trim());
  },
}));
