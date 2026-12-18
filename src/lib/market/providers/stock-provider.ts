import "server-only";

import type { StockUniverseItem } from "../constants";
import type {
  AssetSummary,
  CandleInterval,
  CandlePoint,
  SearchResultItem,
  UnifiedQuote,
} from "../schema";

export type ProviderResponse<T> = {
  data: T;
  isStale: boolean;
  updatedAt: number;
};

export type StockDataProvider = {
  getQuotes: (
    items: readonly StockUniverseItem[],
  ) => Promise<ProviderResponse<UnifiedQuote[]>>;
  getSummary: (
    canonicalSymbol: string,
  ) => Promise<ProviderResponse<AssetSummary>>;
  getCandles: (
    canonicalSymbol: string,
    interval: CandleInterval,
    limit?: number,
    toSeconds?: number,
  ) => Promise<ProviderResponse<CandlePoint[]>>;
  search: (query: string) => Promise<ProviderResponse<SearchResultItem[]>>;
};
