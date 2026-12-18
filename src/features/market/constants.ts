import { RECOMMENDED_WATCHLIST_SYMBOLS } from "@/lib/market/constants";
import { ASSET_CLASS, MARKET_SESSION } from "@/lib/market/schema";
import type { AssetClass, MarketSession } from "@/lib/market/schema";
import { MARKET_TAB } from "@/lib/preferences/schema";
import type { MarketTab } from "@/lib/preferences/schema";

export const MARKET_SORT_KEY = {
  DEFAULT: "default",
  PRICE: "price",
  CHANGE_RATE: "changeRate",
  KIMCHI_PREMIUM: "kimchiPremium",
  TURNOVER: "turnover",
} as const;

export type MarketSortKey =
  (typeof MARKET_SORT_KEY)[keyof typeof MARKET_SORT_KEY];

export const SORT_DIRECTION = {
  DESC: "desc",
  ASC: "asc",
} as const;

export type SortDirection =
  (typeof SORT_DIRECTION)[keyof typeof SORT_DIRECTION];

export type MarketTabItem = {
  value: MarketTab;
  label: string;
};

export const MARKET_TAB_ITEMS: readonly MarketTabItem[] = [
  { value: MARKET_TAB.WATCHLIST, label: "관심종목" },
  { value: MARKET_TAB.ALL, label: "전체" },
  { value: MARKET_TAB.CRYPTO, label: "코인" },
  { value: MARKET_TAB.US_STOCK, label: "미국 주식" },
  { value: MARKET_TAB.KR_STOCK, label: "국내 주식" },
] as const;

export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "COIN",
  [ASSET_CLASS.US_STOCK]: "US",
  [ASSET_CLASS.KR_STOCK]: "KR",
} as const;

export const MARKET_SESSION_LABEL: Record<MarketSession, string> = {
  [MARKET_SESSION.OPEN]: "정규장",
  [MARKET_SESSION.PRE]: "프리",
  [MARKET_SESSION.POST]: "애프터",
  [MARKET_SESSION.CLOSED]: "휴장",
  [MARKET_SESSION.ALWAYS]: "24H",
} as const;

export type RecommendedQuickAddItem = {
  symbol: (typeof RECOMMENDED_WATCHLIST_SYMBOLS)[number];
  label: string;
  subLabel: string;
};

const RECOMMENDED_LABEL_MAP: Record<
  (typeof RECOMMENDED_WATCHLIST_SYMBOLS)[number],
  { label: string; subLabel: string }
> = {
  "CRYPTO-BTC": { label: "BTC", subLabel: "비트코인" },
  "US-NVDA": { label: "NVDA", subLabel: "엔비디아" },
  "KR-005930": { label: "삼성전자", subLabel: "005930" },
  "US-QQQ": { label: "QQQ", subLabel: "나스닥100 ETF" },
};

export const RECOMMENDED_QUICK_ADD_ITEMS: readonly RecommendedQuickAddItem[] =
  RECOMMENDED_WATCHLIST_SYMBOLS.map((symbol) => ({
    symbol,
    label: RECOMMENDED_LABEL_MAP[symbol].label,
    subLabel: RECOMMENDED_LABEL_MAP[symbol].subLabel,
  }));
