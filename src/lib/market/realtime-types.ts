import { z } from "zod";

import { unifiedQuoteSchema } from "./schema";

export const REALTIME_CONNECTION_STATUS = {
  IDLE: "IDLE",
  CONNECTING: "CONNECTING",
  CONNECTED: "CONNECTED",
  RECONNECTING: "RECONNECTING",
  OFFLINE: "OFFLINE",
} as const;

export type RealtimeConnectionStatus =
  (typeof REALTIME_CONNECTION_STATUS)[keyof typeof REALTIME_CONNECTION_STATUS];

export const MARKET_QUOTE_ASSET_TYPE = {
  ALL: "all",
  CRYPTO: "crypto",
  US: "us",
  KR: "kr",
} as const;

export const marketQuoteAssetTypeSchema = z.enum([
  MARKET_QUOTE_ASSET_TYPE.ALL,
  MARKET_QUOTE_ASSET_TYPE.CRYPTO,
  MARKET_QUOTE_ASSET_TYPE.US,
  MARKET_QUOTE_ASSET_TYPE.KR,
]);

export type MarketQuoteAssetType = z.infer<typeof marketQuoteAssetTypeSchema>;

export type UpbitTickerPatch = {
  code: string;
  price: number;
  prevClose: number;
  change: number;
  changeRate: number;
  volume: number;
  turnover: number;
  high: number;
  low: number;
  updatedAt: number;
};

export type RealtimeOrderbookUnit = {
  askPrice: number;
  bidPrice: number;
  askSize: number;
  bidSize: number;
};

export type RealtimeOrderbookSnapshot = {
  symbol: string;
  totalAskSize: number;
  totalBidSize: number;
  units: RealtimeOrderbookUnit[];
  updatedAt: number;
};

export type RealtimeTradeSide = "BID" | "ASK";

export type RealtimeTradeItem = {
  id: string;
  symbol: string;
  price: number;
  volume: number;
  side: RealtimeTradeSide;
  timestamp: number;
};

export const marketQuotesResponseSchema = z.object({
  quotes: z.array(unifiedQuoteSchema),
  binanceUsdtPrices: z.record(z.string(), z.number()),
  usdKrwRate: z.number().nullable(),
  hasStaleData: z.boolean(),
  updatedAt: z.number(),
});

export type MarketQuotesResponse = z.infer<typeof marketQuotesResponseSchema>;
