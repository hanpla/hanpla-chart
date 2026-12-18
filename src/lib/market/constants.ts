import {
  ASSET_CLASS,
  CANDLE_INTERVAL,
  CURRENCY,
  parseCanonicalSymbol,
} from "./schema";
import type { CandleInterval } from "./schema";

export type StockUniverseItem = {
  symbol: string;
  code: string;
  yahooSymbol: string;
  name: string;
  englishName: string;
  assetClass: typeof ASSET_CLASS.US_STOCK | typeof ASSET_CLASS.KR_STOCK;
  currency: typeof CURRENCY.USD | typeof CURRENCY.KRW;
  exchange: string;
};

export const US_STOCK_UNIVERSE: readonly StockUniverseItem[] = [
  {
    symbol: "US-NVDA",
    code: "NVDA",
    yahooSymbol: "NVDA",
    name: "엔비디아",
    englishName: "NVIDIA Corp.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-AAPL",
    code: "AAPL",
    yahooSymbol: "AAPL",
    name: "애플",
    englishName: "Apple Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-MSFT",
    code: "MSFT",
    yahooSymbol: "MSFT",
    name: "마이크로소프트",
    englishName: "Microsoft Corp.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-GOOGL",
    code: "GOOGL",
    yahooSymbol: "GOOGL",
    name: "알파벳 A",
    englishName: "Alphabet Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-AMZN",
    code: "AMZN",
    yahooSymbol: "AMZN",
    name: "아마존",
    englishName: "Amazon.com Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-META",
    code: "META",
    yahooSymbol: "META",
    name: "메타",
    englishName: "Meta Platforms Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-TSLA",
    code: "TSLA",
    yahooSymbol: "TSLA",
    name: "테슬라",
    englishName: "Tesla Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-AMD",
    code: "AMD",
    yahooSymbol: "AMD",
    name: "AMD",
    englishName: "Advanced Micro Devices",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-TSM",
    code: "TSM",
    yahooSymbol: "TSM",
    name: "TSMC",
    englishName: "Taiwan Semiconductor",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE",
  },
  {
    symbol: "US-AVGO",
    code: "AVGO",
    yahooSymbol: "AVGO",
    name: "브로드컴",
    englishName: "Broadcom Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-NFLX",
    code: "NFLX",
    yahooSymbol: "NFLX",
    name: "넷플릭스",
    englishName: "Netflix Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-PLTR",
    code: "PLTR",
    yahooSymbol: "PLTR",
    name: "팔란티어",
    englishName: "Palantir Technologies",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-COIN",
    code: "COIN",
    yahooSymbol: "COIN",
    name: "코인베이스",
    englishName: "Coinbase Global Inc.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-ORCL",
    code: "ORCL",
    yahooSymbol: "ORCL",
    name: "오라클",
    englishName: "Oracle Corp.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE",
  },
  {
    symbol: "US-ARM",
    code: "ARM",
    yahooSymbol: "ARM",
    name: "ARM 홀딩스",
    englishName: "Arm Holdings plc",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-INTC",
    code: "INTC",
    yahooSymbol: "INTC",
    name: "인텔",
    englishName: "Intel Corp.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-BRK-B",
    code: "BRK-B",
    yahooSymbol: "BRK-B",
    name: "버크셔 해서웨이 B",
    englishName: "Berkshire Hathaway B",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE",
  },
  {
    symbol: "US-JPM",
    code: "JPM",
    yahooSymbol: "JPM",
    name: "JP모건 체이스",
    englishName: "JPMorgan Chase & Co.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE",
  },
  {
    symbol: "US-LLY",
    code: "LLY",
    yahooSymbol: "LLY",
    name: "일라이 릴리",
    englishName: "Eli Lilly and Co.",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE",
  },
  {
    symbol: "US-SPY",
    code: "SPY",
    yahooSymbol: "SPY",
    name: "SPDR S&P 500 ETF",
    englishName: "SPDR S&P 500 ETF Trust",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE Arca",
  },
  {
    symbol: "US-QQQ",
    code: "QQQ",
    yahooSymbol: "QQQ",
    name: "인베스코 QQQ ETF",
    englishName: "Invesco QQQ Trust",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-SOXX",
    code: "SOXX",
    yahooSymbol: "SOXX",
    name: "iShares 반도체 ETF",
    englishName: "iShares Semiconductor ETF",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-SCHD",
    code: "SCHD",
    yahooSymbol: "SCHD",
    name: "슈왑 미국 배당주 ETF",
    englishName: "Schwab US Dividend Equity ETF",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE Arca",
  },
  {
    symbol: "US-TLT",
    code: "TLT",
    yahooSymbol: "TLT",
    name: "iShares 20년+ 미국채 ETF",
    englishName: "iShares 20+ Year Treasury Bond ETF",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NASDAQ",
  },
  {
    symbol: "US-VOO",
    code: "VOO",
    yahooSymbol: "VOO",
    name: "뱅가드 S&P 500 ETF",
    englishName: "Vanguard S&P 500 ETF",
    assetClass: ASSET_CLASS.US_STOCK,
    currency: CURRENCY.USD,
    exchange: "NYSE Arca",
  },
] as const;

export const KR_STOCK_UNIVERSE: readonly StockUniverseItem[] = [
  {
    symbol: "KR-005930",
    code: "005930",
    yahooSymbol: "005930.KS",
    name: "삼성전자",
    englishName: "Samsung Electronics",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-000660",
    code: "000660",
    yahooSymbol: "000660.KS",
    name: "SK하이닉스",
    englishName: "SK Hynix",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-373220",
    code: "373220",
    yahooSymbol: "373220.KS",
    name: "LG에너지솔루션",
    englishName: "LG Energy Solution",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-207940",
    code: "207940",
    yahooSymbol: "207940.KS",
    name: "삼성바이오로직스",
    englishName: "Samsung Biologics",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-005380",
    code: "005380",
    yahooSymbol: "005380.KS",
    name: "현대차",
    englishName: "Hyundai Motor",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-000270",
    code: "000270",
    yahooSymbol: "000270.KS",
    name: "기아",
    englishName: "Kia Corp.",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-068270",
    code: "068270",
    yahooSymbol: "068270.KS",
    name: "셀트리온",
    englishName: "Celltrion",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-105560",
    code: "105560",
    yahooSymbol: "105560.KS",
    name: "KB금융",
    englishName: "KB Financial Group",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-055550",
    code: "055550",
    yahooSymbol: "055550.KS",
    name: "신한지주",
    englishName: "Shinhan Financial Group",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-035420",
    code: "035420",
    yahooSymbol: "035420.KS",
    name: "NAVER",
    englishName: "NAVER Corp.",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-035720",
    code: "035720",
    yahooSymbol: "035720.KS",
    name: "카카오",
    englishName: "Kakao Corp.",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-005490",
    code: "005490",
    yahooSymbol: "005490.KS",
    name: "POSCO홀딩스",
    englishName: "POSCO Holdings",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-012450",
    code: "012450",
    yahooSymbol: "012450.KS",
    name: "한화에어로스페이스",
    englishName: "Hanwha Aerospace",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-006400",
    code: "006400",
    yahooSymbol: "006400.KS",
    name: "삼성SDI",
    englishName: "Samsung SDI",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-051910",
    code: "051910",
    yahooSymbol: "051910.KS",
    name: "LG화학",
    englishName: "LG Chem",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-028260",
    code: "028260",
    yahooSymbol: "028260.KS",
    name: "삼성물산",
    englishName: "Samsung C&T",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-066570",
    code: "066570",
    yahooSymbol: "066570.KS",
    name: "LG전자",
    englishName: "LG Electronics",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-329180",
    code: "329180",
    yahooSymbol: "329180.KS",
    name: "HD현대중공업",
    englishName: "HD Hyundai Heavy Industries",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-009540",
    code: "009540",
    yahooSymbol: "009540.KS",
    name: "HD한국조선해양",
    englishName: "HD Korea Shipbuilding",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-034020",
    code: "034020",
    yahooSymbol: "034020.KS",
    name: "두산에너빌리티",
    englishName: "Doosan Enerbility",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-000810",
    code: "000810",
    yahooSymbol: "000810.KS",
    name: "삼성화재",
    englishName: "Samsung Fire & Marine",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
  {
    symbol: "KR-247540",
    code: "247540",
    yahooSymbol: "247540.KQ",
    name: "에코프로비엠",
    englishName: "EcoPro BM",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSDAQ",
  },
  {
    symbol: "KR-086520",
    code: "086520",
    yahooSymbol: "086520.KQ",
    name: "에코프로",
    englishName: "EcoPro",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSDAQ",
  },
  {
    symbol: "KR-196170",
    code: "196170",
    yahooSymbol: "196170.KQ",
    name: "알테오젠",
    englishName: "Alteogen",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSDAQ",
  },
  {
    symbol: "KR-069500",
    code: "069500",
    yahooSymbol: "069500.KS",
    name: "KODEX 200",
    englishName: "KODEX 200 ETF",
    assetClass: ASSET_CLASS.KR_STOCK,
    currency: CURRENCY.KRW,
    exchange: "KOSPI",
  },
] as const;

export const CRYPTO_SEED_NAMES: Record<
  string,
  { name: string; englishName: string }
> = {
  BTC: { name: "비트코인", englishName: "Bitcoin" },
  ETH: { name: "이더리움", englishName: "Ethereum" },
  XRP: { name: "리플", englishName: "XRP" },
  SOL: { name: "솔라나", englishName: "Solana" },
  DOGE: { name: "도지코인", englishName: "Dogecoin" },
  ADA: { name: "에이다", englishName: "Cardano" },
  AVAX: { name: "아발란체", englishName: "Avalanche" },
  SUI: { name: "수이", englishName: "Sui" },
  LINK: { name: "체인링크", englishName: "Chainlink" },
  DOT: { name: "폴카닷", englishName: "Polkadot" },
  TRX: { name: "트론", englishName: "TRON" },
  SHIB: { name: "시바이누", englishName: "Shiba Inu" },
  USDT: { name: "테더", englishName: "Tether" },
  BCH: { name: "비트코인캐시", englishName: "Bitcoin Cash" },
  ETC: { name: "이더리움클래식", englishName: "Ethereum Classic" },
  AAVE: { name: "에이브", englishName: "Aave" },
  NEAR: { name: "니어프로토콜", englishName: "NEAR Protocol" },
  ATOM: { name: "코스모스", englishName: "Cosmos" },
  UNI: { name: "유니스왑", englishName: "Uniswap" },
  POL: { name: "폴리곤", englishName: "Polygon" },
};

export const RECOMMENDED_WATCHLIST_SYMBOLS = [
  "CRYPTO-BTC",
  "US-NVDA",
  "KR-005930",
  "US-QQQ",
] as const;

export const CRYPTO_CANDLE_INTERVALS: readonly CandleInterval[] = [
  CANDLE_INTERVAL.M1,
  CANDLE_INTERVAL.M5,
  CANDLE_INTERVAL.M15,
  CANDLE_INTERVAL.H1,
  CANDLE_INTERVAL.H4,
  CANDLE_INTERVAL.D1,
  CANDLE_INTERVAL.W1,
  CANDLE_INTERVAL.MO1,
] as const;

export const STOCK_CANDLE_INTERVALS: readonly CandleInterval[] = [
  CANDLE_INTERVAL.M15,
  CANDLE_INTERVAL.H1,
  CANDLE_INTERVAL.D1,
  CANDLE_INTERVAL.W1,
  CANDLE_INTERVAL.MO1,
] as const;

const STOCK_UNIVERSE_BY_SYMBOL = new Map<string, StockUniverseItem>(
  [...US_STOCK_UNIVERSE, ...KR_STOCK_UNIVERSE].map((item) => [
    item.symbol,
    item,
  ]),
);

/**
 * Looks up a curated stock universe item by its canonical symbol.
 */
export const findStockUniverseItem = (
  canonicalSymbol: string,
): StockUniverseItem | undefined => {
  const parsed = parseCanonicalSymbol(canonicalSymbol);
  if (!parsed) {
    return undefined;
  }
  return STOCK_UNIVERSE_BY_SYMBOL.get(parsed.symbol);
};

/**
 * Resolves a canonical symbol to its Yahoo Finance ticker symbol (for US/KR stocks).
 */
export const resolveYahooSymbol = (canonicalSymbol: string): string | null => {
  const universeItem = findStockUniverseItem(canonicalSymbol);
  if (universeItem) {
    return universeItem.yahooSymbol;
  }

  const parsed = parseCanonicalSymbol(canonicalSymbol);
  if (!parsed) {
    return null;
  }

  switch (parsed.assetClass) {
    case ASSET_CLASS.US_STOCK:
      return parsed.code;
    case ASSET_CLASS.KR_STOCK:
      return `${parsed.code}.KS`;
    case ASSET_CLASS.CRYPTO:
      return null;
  }
};
