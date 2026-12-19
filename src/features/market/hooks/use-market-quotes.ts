"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { resolveStockQuotesRefetchInterval } from "@/lib/market/polling";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { marketQuotesResponseSchema } from "@/lib/market/realtime-types";
import type { MarketQuotesResponse } from "@/lib/market/realtime-types";
import { ASSET_CLASS } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import { marketWsManager } from "@/lib/market/ws-manager";

export const MARKET_QUOTES_QUERY_KEY = ["market", "quotes", "all"] as const;

const QUOTES_STALE_TIME_MS = 20_000;
const EMPTY_QUOTES: readonly UnifiedQuote[] = [];

const fetchMarketQuotesClient = async (): Promise<MarketQuotesResponse> => {
  const response = await fetch("/api/market/quotes?assetType=all", {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to load market quotes (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  const parsed = marketQuotesResponseSchema.parse(rawJson);

  useRealtimeQuoteStore.getState().hydrateSnapshot({
    quotes: parsed.quotes,
    binanceUsdtPrices: parsed.binanceUsdtPrices,
    usdKrwRate: parsed.usdKrwRate,
  });

  return parsed;
};

export const useMarketQuotes = () => {
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: MARKET_QUOTES_QUERY_KEY,
    queryFn: fetchMarketQuotesClient,
    staleTime: QUOTES_STALE_TIME_MS,
    refetchInterval: (query) =>
      resolveStockQuotesRefetchInterval(query.state.data?.quotes),
    refetchIntervalInBackground: false,
  });

  const cryptoCodesKey = useMemo(() => {
    if (!data?.quotes) {
      return "";
    }

    return data.quotes
      .filter((quote) => quote.assetClass === ASSET_CLASS.CRYPTO)
      .map((quote) => quote.code.toUpperCase())
      .sort()
      .join(",");
  }, [data]);

  useEffect(() => {
    if (!cryptoCodesKey) {
      return undefined;
    }

    const cryptoCodes = cryptoCodesKey.split(",");
    return marketWsManager.subscribeTicker(cryptoCodes);
  }, [cryptoCodesKey]);

  return {
    snapshotQuotes: data?.quotes ?? EMPTY_QUOTES,
    hasStaleData: data?.hasStaleData ?? false,
    updatedAt: data?.updatedAt ?? null,
    isLoading,
    isError,
    isFetching,
    refetch,
  };
};
