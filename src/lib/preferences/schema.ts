import { z } from "zod";

export const STORAGE_KEYS = {
  WATCHLIST: "hanpla_chart:v1:watchlist",
  COLOR_SCHEME: "hanpla_chart:v1:color_scheme",
  RECENT_SEARCHES: "hanpla_chart:v1:recent_searches",
  MARKET_TAB: "hanpla_chart:v1:market_tab",
  PRICE_ALERTS: "hanpla_chart:v1:price_alerts",
  ALERT_SOUND_MUTED: "hanpla_chart:v1:alert_sound_muted",
} as const;

export const COLOR_SCHEME = {
  KR: "kr",
  GLOBAL: "global",
} as const;

export const colorSchemeSchema = z.enum([COLOR_SCHEME.KR, COLOR_SCHEME.GLOBAL]);
export type ColorScheme = z.infer<typeof colorSchemeSchema>;

export const MARKET_TAB = {
  WATCHLIST: "watchlist",
  ALL: "all",
  CRYPTO: "crypto",
  US_STOCK: "us_stock",
  KR_STOCK: "kr_stock",
} as const;

export const marketTabSchema = z.enum([
  MARKET_TAB.WATCHLIST,
  MARKET_TAB.ALL,
  MARKET_TAB.CRYPTO,
  MARKET_TAB.US_STOCK,
  MARKET_TAB.KR_STOCK,
]);
export type MarketTab = z.infer<typeof marketTabSchema>;

export const MAX_RECENT_SEARCHES = 8;

export const watchlistSchema = z.array(z.string().trim().min(1));

export const recentSearchesSchema = z
  .array(z.string().trim().min(1))
  .max(MAX_RECENT_SEARCHES);
