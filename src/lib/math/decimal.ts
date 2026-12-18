import Big from "big.js";

const NUMERIC_LITERAL_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

export type KimchiPremiumResult = {
  premiumPercent: number;
  globalKrwPrice: number;
  diffKrw: number;
};

export type SpreadResult = {
  spread: number;
  spreadPercent: number;
};

/**
 * Safely converts a numeric input to a `Big` instance, rejecting null,
 * undefined, NaN, Infinity, and malformed strings.
 */
export const toBig = (
  value: number | string | null | undefined,
): Big | null => {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? new Big(value) : null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || !NUMERIC_LITERAL_PATTERN.test(trimmed)) {
    return null;
  }

  try {
    return new Big(trimmed);
  } catch (error: unknown) {
    console.warn("[decimal] Failed to parse Big value:", trimmed, error);
    return null;
  }
};

/**
 * Calculates absolute price change (`current - prevClose`) using exact decimal math.
 */
export const calculateChange = (
  current: number,
  prevClose: number,
): number | null => {
  const curr = toBig(current);
  const prev = toBig(prevClose);

  if (!curr || !prev) {
    return null;
  }

  return curr.minus(prev).toNumber();
};

/**
 * Calculates percentage change (`((current - prevClose) / prevClose) * 100`).
 * Returns `null` when `prevClose <= 0` or inputs are non-finite.
 */
export const calculateChangeRate = (
  current: number,
  prevClose: number,
  decimals = 2,
): number | null => {
  const curr = toBig(current);
  const prev = toBig(prevClose);

  if (!curr || !prev || prev.lte(0)) {
    return null;
  }

  const dp = Number.isInteger(decimals) && decimals >= 0 ? decimals : 2;
  return curr
    .minus(prev)
    .div(prev)
    .times(100)
    .round(dp, Big.roundHalfUp)
    .toNumber();
};

/**
 * Calculates Kimchi Premium (%) and KRW price differential against Binance USDT.
 * Formula: ((upbitKrw - binanceUsdt * usdKrwRate) / (binanceUsdt * usdKrwRate)) * 100
 */
export const calculateKimchiPremium = (
  upbitKrwPrice: number,
  binanceUsdtPrice: number,
  usdKrwRate: number,
): KimchiPremiumResult | null => {
  const upbit = toBig(upbitKrwPrice);
  const binance = toBig(binanceUsdtPrice);
  const rate = toBig(usdKrwRate);

  if (
    !upbit ||
    !binance ||
    !rate ||
    upbit.lte(0) ||
    binance.lte(0) ||
    rate.lte(0)
  ) {
    return null;
  }

  const globalKrw = binance.times(rate);
  if (globalKrw.lte(0)) {
    return null;
  }

  const diff = upbit.minus(globalKrw);
  const premium = diff.div(globalKrw).times(100);

  return {
    premiumPercent: premium.round(2, Big.roundHalfUp).toNumber(),
    globalKrwPrice: globalKrw.toNumber(),
    diffKrw: diff.toNumber(),
  };
};

/**
 * Calculates normalized return (%) relative to a base price.
 */
export const calculateNormalizedReturn = (
  price: number,
  basePrice: number,
): number | null => {
  const curr = toBig(price);
  const base = toBig(basePrice);

  if (!curr || !base || base.lte(0)) {
    return null;
  }

  return curr
    .minus(base)
    .div(base)
    .times(100)
    .round(4, Big.roundHalfUp)
    .toNumber();
};

/**
 * Calculates best ask/bid spread in quote units and percentage of ask price.
 */
export const calculateSpread = (
  askPrice: number,
  bidPrice: number,
): SpreadResult | null => {
  const ask = toBig(askPrice);
  const bid = toBig(bidPrice);

  if (!ask || !bid || ask.lte(0) || bid.lte(0)) {
    return null;
  }

  const spread = ask.minus(bid);
  const spreadPercent = spread
    .div(ask)
    .times(100)
    .round(4, Big.roundHalfUp)
    .toNumber();

  return {
    spread: spread.toNumber(),
    spreadPercent,
  };
};
