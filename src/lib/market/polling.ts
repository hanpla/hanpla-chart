import { ASSET_CLASS, MARKET_SESSION } from "./schema";
import type { UnifiedQuote } from "./schema";

export const ACTIVE_MARKET_REFETCH_INTERVAL_MS = 30_000;
export const CLOSED_MARKET_REFETCH_INTERVAL_MS = 5 * 60_000;

/**
 * Relaxes stock polling to 5 minutes only when stock quotes exist and every
 * tracked stock market session is closed.
 */
export const resolveStockQuotesRefetchInterval = (
  quotes: readonly UnifiedQuote[] | undefined,
): number => {
  if (!quotes || quotes.length === 0) {
    return ACTIVE_MARKET_REFETCH_INTERVAL_MS;
  }

  const stockQuotes = quotes.filter(
    (quote) =>
      quote.assetClass === ASSET_CLASS.US_STOCK ||
      quote.assetClass === ASSET_CLASS.KR_STOCK,
  );

  if (
    stockQuotes.length > 0 &&
    stockQuotes.every((quote) => quote.marketSession === MARKET_SESSION.CLOSED)
  ) {
    return CLOSED_MARKET_REFETCH_INTERVAL_MS;
  }

  return ACTIVE_MARKET_REFETCH_INTERVAL_MS;
};
