import { ASSET_CLASS } from "@/lib/market/schema";
import type { AssetClass } from "@/lib/market/schema";

import { COMPARE_RANGE } from "./schema";
import type { CompareRange } from "./schema";

export const MIN_COMPARE_SYMBOLS = 2;
export const MAX_COMPARE_SYMBOLS = 5;

export const DEFAULT_COMPARE_SYMBOLS: readonly string[] = [
  "CRYPTO-BTC",
  "US-NVDA",
  "US-QQQ",
  "KR-005930",
] as const;

export const QUICK_PICK_SYMBOLS: readonly string[] = [
  "CRYPTO-BTC",
  "CRYPTO-ETH",
  "CRYPTO-SOL",
  "US-NVDA",
  "US-AAPL",
  "US-QQQ",
  "US-SPY",
  "KR-005930",
  "KR-000660",
  "KR-069500",
] as const;

export const COMPARE_SERIES_COLORS: readonly string[] = [
  "#E5A93C",
  "#38BDF8",
  "#A78BFA",
  "#34D399",
  "#FB7185",
] as const;

export type CompareRangeOption = {
  value: CompareRange;
  label: string;
  description: string;
};

export const COMPARE_RANGE_OPTIONS: readonly CompareRangeOption[] = [
  { value: COMPARE_RANGE.W1, label: "1W", description: "최근 1주" },
  { value: COMPARE_RANGE.M1, label: "1M", description: "최근 1개월" },
  { value: COMPARE_RANGE.M3, label: "3M", description: "최근 3개월" },
  { value: COMPARE_RANGE.M6, label: "6M", description: "최근 6개월" },
  { value: COMPARE_RANGE.YTD, label: "YTD", description: "연초 이후" },
  { value: COMPARE_RANGE.Y1, label: "1Y", description: "최근 1년" },
] as const;

export type ComparePreset = {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  symbols: readonly string[];
};

export const COMPARE_PRESETS: readonly ComparePreset[] = [
  {
    id: "multi-asset",
    label: "멀티 에셋 대표",
    shortLabel: "멀티 에셋",
    description: "BTC · NVDA · QQQ · 삼성전자",
    symbols: ["CRYPTO-BTC", "US-NVDA", "US-QQQ", "KR-005930"],
  },
  {
    id: "crypto-major",
    label: "크립토 메이저",
    shortLabel: "크립토",
    description: "BTC · ETH · SOL",
    symbols: ["CRYPTO-BTC", "CRYPTO-ETH", "CRYPTO-SOL"],
  },
  {
    id: "big-tech",
    label: "글로벌 vs 국내 빅테크",
    shortLabel: "빅테크",
    description: "NVDA · AAPL · MSFT · 삼성전자 · SK하이닉스",
    symbols: ["US-NVDA", "US-AAPL", "US-MSFT", "KR-005930", "KR-000660"],
  },
  {
    id: "etf-kospi",
    label: "미국 대표 ETF vs 코스피",
    shortLabel: "ETF/지수",
    description: "SPY · QQQ · KODEX 200",
    symbols: ["US-SPY", "US-QQQ", "KR-069500"],
  },
] as const;

export const ASSET_CLASS_SHORT_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "COIN",
  [ASSET_CLASS.US_STOCK]: "US",
  [ASSET_CLASS.KR_STOCK]: "KR",
};

export const ASSET_CLASS_FULL_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "코인",
  [ASSET_CLASS.US_STOCK]: "미국 주식",
  [ASSET_CLASS.KR_STOCK]: "국내 주식",
};

export const ASSET_CLASS_BADGE_CLASS: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]:
    "border-accent-border/70 bg-accent-subtle/60 text-accent",
  [ASSET_CLASS.US_STOCK]:
    "border-terminal-border bg-terminal-elevated text-terminal-primary",
  [ASSET_CLASS.KR_STOCK]:
    "border-terminal-border bg-terminal-surface text-terminal-secondary",
};

export const resolveCompareColor = (index: number): string =>
  COMPARE_SERIES_COLORS[index % COMPARE_SERIES_COLORS.length] ?? "#E5A93C";
