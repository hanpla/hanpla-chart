"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { parseCanonicalSymbol } from "@/lib/market/schema";

import {
  DEFAULT_COMPARE_SYMBOLS,
  MAX_COMPARE_SYMBOLS,
} from "../constants";
import { parseRangeParam, parseSymbolsParam } from "../schema";
import type { CompareRange } from "../schema";

export type UseCompareUrlStateInput = {
  initialSymbols: readonly string[];
  initialRange: CompareRange;
};

/**
 * Synchronizes selected comparison symbols and period range with URL query parameters
 * so page reloads and shared links reproduce the exact chart state.
 */
export const useCompareUrlState = ({
  initialSymbols,
  initialRange,
}: UseCompareUrlStateInput) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawSymbolsParam = searchParams.get("symbols");
  const rawRangeParam = searchParams.get("range");

  const symbols = useMemo<string[]>(() => {
    const parsedFromUrl = parseSymbolsParam(
      rawSymbolsParam,
      MAX_COMPARE_SYMBOLS,
    );
    if (parsedFromUrl.length > 0) {
      return parsedFromUrl;
    }
    if (initialSymbols.length > 0) {
      return [...initialSymbols];
    }
    return [...DEFAULT_COMPARE_SYMBOLS];
  }, [rawSymbolsParam, initialSymbols]);

  const range = useMemo<CompareRange>(() => {
    if (rawRangeParam !== null) {
      return parseRangeParam(rawRangeParam);
    }
    return initialRange;
  }, [rawRangeParam, initialRange]);

  const updateUrl = useCallback(
    (nextSymbols: readonly string[], nextRange: CompareRange) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("symbols", nextSymbols.join(","));
      params.set("range", nextRange);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const setSymbols = useCallback(
    (nextSymbols: readonly string[]) => {
      const deduped = parseSymbolsParam(
        nextSymbols.join(","),
        MAX_COMPARE_SYMBOLS,
      );
      if (deduped.length === 0) {
        return;
      }
      updateUrl(deduped, range);
    },
    [range, updateUrl],
  );

  const addSymbol = useCallback(
    (rawSymbol: string) => {
      const parsed = parseCanonicalSymbol(rawSymbol);
      if (!parsed) {
        return;
      }
      if (symbols.includes(parsed.symbol)) {
        return;
      }
      if (symbols.length >= MAX_COMPARE_SYMBOLS) {
        return;
      }
      updateUrl([...symbols, parsed.symbol], range);
    },
    [range, symbols, updateUrl],
  );

  const removeSymbol = useCallback(
    (symbolToRemove: string) => {
      if (symbols.length <= 1) {
        return;
      }
      const next = symbols.filter((symbol) => symbol !== symbolToRemove);
      if (next.length === 0) {
        return;
      }
      updateUrl(next, range);
    },
    [range, symbols, updateUrl],
  );

  const applyPreset = useCallback(
    (presetSymbols: readonly string[]) => {
      const deduped = parseSymbolsParam(
        presetSymbols.join(","),
        MAX_COMPARE_SYMBOLS,
      );
      if (deduped.length === 0) {
        return;
      }
      updateUrl(deduped, range);
    },
    [range, updateUrl],
  );

  const setRange = useCallback(
    (nextRange: CompareRange) => {
      if (nextRange === range) {
        return;
      }
      updateUrl(symbols, nextRange);
    },
    [range, symbols, updateUrl],
  );

  return {
    symbols,
    range,
    canAddMore: symbols.length < MAX_COMPARE_SYMBOLS,
    setSymbols,
    addSymbol,
    removeSymbol,
    applyPreset,
    setRange,
  };
};
