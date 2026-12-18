import {
  ASSET_CLASS,
  CANDLE_INTERVAL,
  MARKET_SESSION,
} from "@/lib/market/schema";
import type {
  AssetClass,
  CandleInterval,
  MarketSession,
} from "@/lib/market/schema";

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

export const CANDLE_INTERVAL_LABEL: Record<CandleInterval, string> = {
  [CANDLE_INTERVAL.M1]: "1분",
  [CANDLE_INTERVAL.M5]: "5분",
  [CANDLE_INTERVAL.M15]: "15분",
  [CANDLE_INTERVAL.H1]: "1시간",
  [CANDLE_INTERVAL.H4]: "4시간",
  [CANDLE_INTERVAL.D1]: "1일",
  [CANDLE_INTERVAL.W1]: "1주",
  [CANDLE_INTERVAL.MO1]: "1달",
} as const;

export type MaKey = "ma5" | "ma20" | "ma60";

export type MaVisibility = Record<MaKey, boolean>;

export const DEFAULT_MA_VISIBILITY: MaVisibility = {
  ma5: true,
  ma20: true,
  ma60: false,
} as const;

export const MA_SERIES_CONFIG: readonly {
  key: MaKey;
  period: number;
  label: string;
  color: string;
}[] = [
  { key: "ma5", period: 5, label: "MA5", color: "#F59E0B" },
  { key: "ma20", period: 20, label: "MA20", color: "#38BDF8" },
  { key: "ma60", period: 60, label: "MA60", color: "#A855F7" },
] as const;
