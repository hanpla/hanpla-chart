"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { ASSET_CLASS, parseCanonicalSymbol } from "@/lib/market/schema";
import { marketWsManager } from "@/lib/market/ws-manager";

import { assetSummaryResponseSchema } from "../schema";
import type { AssetSummaryResponse } from "../schema";

class AssetSummaryRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AssetSummaryRequestError";
    this.status = status;
  }
}

const fetchAssetSummaryClient = async (
  canonicalSymbol: string,
): Promise<AssetSummaryResponse> => {
  const response = await fetch(
    `/api/assets/${encodeURIComponent(canonicalSymbol)}/summary`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    let errorMessage = `Failed to load asset summary (${response.status}).`;
    try {
      const errorJson: unknown = await response.json();
      if (
        typeof errorJson === "object" &&
        errorJson !== null &&
        "error" in errorJson &&
        typeof errorJson.error === "string"
      ) {
        errorMessage = errorJson.error;
      }
    } catch (parseError: unknown) {
      console.warn(
        "[use-asset-summary] Failed to parse error response body:",
        parseError,
      );
    }
    throw new AssetSummaryRequestError(errorMessage, response.status);
  }

  const rawJson: unknown = await response.json();
  const parsed = assetSummaryResponseSchema.parse(rawJson);

  useRealtimeQuoteStore.getState().hydrateSnapshot({
    quotes: [parsed.summary.quote],
    usdKrwRate: parsed.usdKrwRate,
  });

  return parsed;
};

/**
 * Fetches and polls an asset summary, hydrates the realtime store,
 * and subscribes to WebSocket ticker ticks when the asset is crypto.
 */
export const useAssetSummary = (rawSymbol: string) => {
  const parsedSymbol = parseCanonicalSymbol(rawSymbol);
  const isInvalidSymbol = parsedSymbol === null;
  const normalizedSymbol = parsedSymbol?.symbol ?? rawSymbol.trim().toUpperCase();
  const isCrypto = parsedSymbol?.assetClass === ASSET_CLASS.CRYPTO;
  const cryptoCode = isCrypto ? parsedSymbol.code : null;

  const query = useQuery({
    queryKey: ["asset", "summary", normalizedSymbol],
    queryFn: () => fetchAssetSummaryClient(normalizedSymbol),
    enabled: !isInvalidSymbol,
    staleTime: isCrypto ? 30_000 : 15_000,
    refetchInterval: isCrypto ? 60_000 : 30_000,
    refetchIntervalInBackground: false,
    retry: (failureCount, error) => {
      if (
        error instanceof AssetSummaryRequestError &&
        (error.status === 400 || error.status === 404)
      ) {
        return false;
      }
      return failureCount < 1;
    },
  });

  const isNotFound =
    isInvalidSymbol ||
    (query.error instanceof AssetSummaryRequestError &&
      (query.error.status === 400 || query.error.status === 404));

  useEffect(() => {
    if (!cryptoCode || isNotFound) {
      return undefined;
    }

    return marketWsManager.subscribeTicker([cryptoCode]);
  }, [cryptoCode, isNotFound]);

  return {
    parsedSymbol,
    normalizedSymbol,
    isInvalidSymbol,
    isNotFound,
    data: query.data,
    isLoading: !isInvalidSymbol && query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
};
