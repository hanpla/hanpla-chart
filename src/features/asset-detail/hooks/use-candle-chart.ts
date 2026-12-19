"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";

import {
  CRYPTO_CANDLE_INTERVALS,
  STOCK_CANDLE_INTERVALS,
} from "@/lib/market/constants";
import { ASSET_CLASS, CANDLE_INTERVAL } from "@/lib/market/schema";
import type {
  AssetClass,
  CandleInterval,
  CandlePoint,
} from "@/lib/market/schema";

import { DEFAULT_MA_VISIBILITY } from "../constants";
import type { MaKey, MaVisibility } from "../constants";
import { calculateSmaSeries } from "../lib/moving-average";
import { assetCandlesResponseSchema } from "../schema";
import type { AssetCandlesResponse } from "../schema";

const CANDLE_LIMIT = 200;
const BACKFILL_ERROR_COOLDOWN_MS = 10_000;

const mergeAndSortCandles = (
  older: readonly CandlePoint[],
  newer: readonly CandlePoint[],
): CandlePoint[] => {
  const byTime = new Map<number, CandlePoint>();
  for (const candle of older) {
    byTime.set(candle.time, candle);
  }
  for (const candle of newer) {
    byTime.set(candle.time, candle);
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
};

const fetchAssetCandlesClient = async (
  canonicalSymbol: string,
  interval: CandleInterval,
  toSeconds?: number,
): Promise<AssetCandlesResponse> => {
  const params = new URLSearchParams({
    interval,
    limit: String(CANDLE_LIMIT),
  });
  if (toSeconds !== undefined) {
    params.set("to", String(toSeconds));
  }

  const response = await fetch(
    `/api/assets/${encodeURIComponent(canonicalSymbol)}/candles?${params.toString()}`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(`Failed to load candles (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  return assetCandlesResponseSchema.parse(rawJson);
};

/**
 * Manages timeframe selection, MA overlay toggles, initial candle query,
 * and left-scroll historical candle backfill.
 */
export const useCandleChart = (
  normalizedSymbol: string,
  assetClass: AssetClass | null,
  isEnabled = true,
) => {
  const availableIntervals =
    assetClass === ASSET_CLASS.CRYPTO
      ? CRYPTO_CANDLE_INTERVALS
      : STOCK_CANDLE_INTERVALS;

  const [selectedInterval, setSelectedInterval] = useState<CandleInterval>(
    CANDLE_INTERVAL.D1,
  );
  const [maVisibility, setMaVisibility] = useState<MaVisibility>(
    DEFAULT_MA_VISIBILITY,
  );
  const [olderCandlesByKey, setOlderCandlesByKey] = useState<
    Record<string, CandlePoint[]>
  >({});
  const [exhaustedKeys, setExhaustedKeys] = useState<Record<string, boolean>>(
    {},
  );
  const [loadingMoreKey, setLoadingMoreKey] = useState<string | null>(null);
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const errorCooldownUntilRef = useRef<Map<string, number>>(new Map());

  const effectiveInterval = availableIntervals.includes(selectedInterval)
    ? selectedInterval
    : CANDLE_INTERVAL.D1;

  const seriesKey = `${normalizedSymbol}:${effectiveInterval}`;

  const isIntraday =
    effectiveInterval === CANDLE_INTERVAL.M1 ||
    effectiveInterval === CANDLE_INTERVAL.M5 ||
    effectiveInterval === CANDLE_INTERVAL.M15 ||
    effectiveInterval === CANDLE_INTERVAL.H1 ||
    effectiveInterval === CANDLE_INTERVAL.H4;

  const query = useQuery({
    queryKey: ["asset", "candles", normalizedSymbol, effectiveInterval],
    queryFn: () =>
      fetchAssetCandlesClient(normalizedSymbol, effectiveInterval),
    enabled: isEnabled && assetClass !== null && normalizedSymbol.length > 0,
    staleTime: isIntraday ? 30_000 : 5 * 60_000,
    retry: 1,
  });

  const candles = useMemo(() => {
    const initialBars = query.data?.candles ?? [];
    const olderBars = olderCandlesByKey[seriesKey] ?? [];
    if (olderBars.length === 0) {
      return initialBars;
    }
    return mergeAndSortCandles(olderBars, initialBars);
  }, [query.data?.candles, olderCandlesByKey, seriesKey]);

  const sma5 = useMemo(() => calculateSmaSeries(candles, 5), [candles]);
  const sma20 = useMemo(() => calculateSmaSeries(candles, 20), [candles]);
  const sma60 = useMemo(() => calculateSmaSeries(candles, 60), [candles]);

  const isExhausted = exhaustedKeys[seriesKey] ?? false;

  const loadOlderCandles = useCallback(async () => {
    if (
      !isEnabled ||
      assetClass === null ||
      isExhausted ||
      inFlightKeysRef.current.has(seriesKey) ||
      (errorCooldownUntilRef.current.get(seriesKey) ?? 0) > Date.now() ||
      candles.length === 0
    ) {
      return;
    }

    const earliestTime = candles[0]?.time;
    if (typeof earliestTime !== "number" || earliestTime <= 0) {
      return;
    }

    const requestKey = seriesKey;
    const targetSymbol = normalizedSymbol;
    const targetInterval = effectiveInterval;

    inFlightKeysRef.current.add(requestKey);
    setLoadingMoreKey(requestKey);

    try {
      const response = await fetchAssetCandlesClient(
        targetSymbol,
        targetInterval,
        earliestTime,
      );

      const strictlyOlder = response.candles.filter(
        (bar) => bar.time < earliestTime,
      );

      if (response.candles.length === 0 || strictlyOlder.length === 0) {
        setExhaustedKeys((prev) => ({
          ...prev,
          [requestKey]: true,
        }));
        return;
      }

      errorCooldownUntilRef.current.delete(requestKey);
      setOlderCandlesByKey((prev) => ({
        ...prev,
        [requestKey]: mergeAndSortCandles(
          strictlyOlder,
          prev[requestKey] ?? [],
        ),
      }));
    } catch (error: unknown) {
      console.warn(
        `[use-candle-chart] Backfill failed for ${requestKey}:`,
        error,
      );
      errorCooldownUntilRef.current.set(
        requestKey,
        Date.now() + BACKFILL_ERROR_COOLDOWN_MS,
      );
    } finally {
      inFlightKeysRef.current.delete(requestKey);
      setLoadingMoreKey((current) =>
        current === requestKey ? null : current,
      );
    }
  }, [
    isEnabled,
    assetClass,
    isExhausted,
    seriesKey,
    candles,
    normalizedSymbol,
    effectiveInterval,
  ]);

  const handleToggleMa = (key: MaKey) => {
    setMaVisibility((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return {
    interval: effectiveInterval,
    setInterval: setSelectedInterval,
    availableIntervals,
    maVisibility,
    toggleMa: handleToggleMa,
    candles,
    sma5,
    sma20,
    sma60,
    isLoading: isEnabled && assetClass !== null && query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    isStale: query.data?.isStale ?? false,
    updatedAt: query.data?.updatedAt ?? null,
    refetch: query.refetch,
    loadOlderCandles,
    isLoadingMore: loadingMoreKey === seriesKey,
    hasMoreHistory: !isExhausted,
  };
};
