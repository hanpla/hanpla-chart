import "server-only";

import { z } from "zod";

import { serverCache } from "../../cache/server-ttl-cache";

const BINANCE_PRIMARY_URL = "https://api.binance.com/api/v3/ticker/price";
const BINANCE_FALLBACK_URL =
  "https://data-api.binance.vision/api/v3/ticker/price";
const REQUEST_TIMEOUT_MS = 8_000;
const BINANCE_TTL_MS = 15_000;

const binanceTickerListSchema = z.array(
  z.object({
    symbol: z.string(),
    price: z.string(),
  }),
);

const fetchTickerPriceFromUrl = async (
  url: string,
): Promise<Record<string, number>> => {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Binance API error (${response.status}): ${url}`);
  }

  const raw: unknown = await response.json();
  const parsed = binanceTickerListSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Binance API schema mismatch for ${url}: ${parsed.error.issues[0]?.message ?? "invalid payload"}`,
    );
  }

  const prices: Record<string, number> = {};
  for (const entry of parsed.data) {
    if (!entry.symbol.endsWith("USDT") || entry.symbol.length <= 4) {
      continue;
    }

    const numericPrice = Number(entry.price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      continue;
    }

    const baseAsset = entry.symbol.slice(0, -4).toUpperCase();
    prices[baseAsset] = numericPrice;
  }

  return prices;
};

/**
 * Fetches Binance USDT spot prices keyed by base asset (`BTC`, `ETH`, ...)
 * with automatic fallback to `data-api.binance.vision` on failure or HTTP 451.
 */
export const fetchBinanceUsdtPrices = async (): Promise<{
  data: Record<string, number>;
  isStale: boolean;
  updatedAt: number;
}> => {
  const result = await serverCache.getOrFetch(
    "binance:usdt-prices",
    async () => {
      try {
        return await fetchTickerPriceFromUrl(BINANCE_PRIMARY_URL);
      } catch (primaryError: unknown) {
        console.warn(
          "[binance] Primary endpoint failed; retrying fallback endpoint.",
          primaryError,
        );
        return await fetchTickerPriceFromUrl(BINANCE_FALLBACK_URL);
      }
    },
    { ttlMs: BINANCE_TTL_MS },
  );

  return {
    data: result.data,
    isStale: result.isStale,
    updatedAt: result.updatedAt,
  };
};
