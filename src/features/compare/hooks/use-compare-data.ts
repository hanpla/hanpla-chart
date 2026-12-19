"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { compareResponseSchema } from "../schema";
import type { CompareRange, CompareResponse } from "../schema";

const COMPARE_STALE_TIME_MS = 60_000;
const COMPARE_GC_TIME_MS = 5 * 60_000;

const fetchComparePayload = async (
  symbols: readonly string[],
  range: CompareRange,
  signal: AbortSignal,
): Promise<CompareResponse> => {
  const params = new URLSearchParams({
    symbols: symbols.join(","),
    range,
  });

  const response = await fetch(`/api/compare?${params.toString()}`, {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    let errorMessage = `비교 데이터를 불러오지 못했습니다 (${response.status}).`;
    try {
      const body: unknown = await response.json();
      if (
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "string" &&
        body.error.trim().length > 0
      ) {
        errorMessage = body.error;
      }
    } catch (parseError: unknown) {
      console.warn(
        "[use-compare-data] Failed to parse error response body:",
        parseError,
      );
    }
    throw new Error(errorMessage);
  }

  const rawJson: unknown = await response.json();
  return compareResponseSchema.parse(rawJson);
};

/**
 * Fetches normalized multi-asset return comparison data via React Query.
 */
export const useCompareData = (
  symbols: readonly string[],
  range: CompareRange,
) => {
  const symbolsKey = symbols.join(",");

  return useQuery({
    queryKey: ["compare", symbolsKey, range],
    queryFn: ({ signal }) => fetchComparePayload(symbols, range, signal),
    enabled: symbols.length > 0,
    staleTime: COMPARE_STALE_TIME_MS,
    gcTime: COMPARE_GC_TIME_MS,
    placeholderData: keepPreviousData,
  });
};
