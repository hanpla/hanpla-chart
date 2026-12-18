import Big from "big.js";

import { ASSET_CLASS, CURRENCY } from "../market/schema";
import type { AssetClass, Currency } from "../market/schema";
import { toBig } from "./decimal";

export type FormatPriceOptions = {
  shouldShowSymbol?: boolean;
};

const ZERO_BODY_PATTERN = /^0(\.0+)?$/;

const addThousandsCommas = (numericStr: string): string => {
  const [integerPart, fractionPart] = numericStr.split(".");
  const formattedInt = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fractionPart !== undefined
    ? `${formattedInt}.${fractionPart}`
    : formattedInt;
};

const trimTrailingZeros = (numericStr: string, minFractionDigits = 0): string => {
  const [integerPart, fractionPart] = numericStr.split(".");
  if (!fractionPart) {
    return integerPart;
  }

  let end = fractionPart.length;
  while (end > minFractionDigits && fractionPart[end - 1] === "0") {
    end -= 1;
  }

  const trimmedFraction = fractionPart.slice(0, end);
  return trimmedFraction.length > 0
    ? `${integerPart}.${trimmedFraction}`
    : integerPart;
};

const formatUnsignedPriceBody = (
  absPrice: Big,
  currency: Currency,
  assetClass: AssetClass,
): string => {
  if (currency === CURRENCY.KRW && assetClass === ASSET_CLASS.KR_STOCK) {
    return addThousandsCommas(absPrice.toFixed(0, Big.roundHalfUp));
  }

  if (currency === CURRENCY.KRW) {
    if (absPrice.eq(0)) {
      return "0";
    }
    if (absPrice.gte(1000)) {
      return addThousandsCommas(absPrice.toFixed(0, Big.roundHalfUp));
    }
    if (absPrice.gte(100)) {
      return addThousandsCommas(absPrice.toFixed(1, Big.roundHalfUp));
    }
    if (absPrice.gte(1)) {
      return addThousandsCommas(absPrice.toFixed(2, Big.roundHalfUp));
    }
    // Preserve up to 6 significant digits for sub-1 KRW tokens while trimming trailing zeros.
    const dp = Math.min(10, Math.max(0, 5 - absPrice.e));
    return trimTrailingZeros(absPrice.toFixed(dp, Big.roundHalfUp), 0);
  }

  // USD / USDT formatting
  if (absPrice.eq(0)) {
    return "0.00";
  }
  if (absPrice.gte(1)) {
    return addThousandsCommas(absPrice.toFixed(2, Big.roundHalfUp));
  }
  const usdFraction = absPrice.lt("0.0001")
    ? absPrice.toFixed(6, Big.roundHalfUp)
    : absPrice.toFixed(4, Big.roundHalfUp);
  return trimTrailingZeros(usdFraction, 2);
};

/**
 * Formats an asset price with currency and price-tier-aware precision.
 */
export const formatPrice = (
  price: number,
  currency: Currency,
  assetClass: AssetClass,
  options?: FormatPriceOptions,
): string => {
  const bigPrice = toBig(price);
  if (!bigPrice) {
    return "-";
  }

  const isNegative = bigPrice.lt(0);
  const absPrice = bigPrice.abs();
  const body = formatUnsignedPriceBody(absPrice, currency, assetClass);
  const isZeroBody = ZERO_BODY_PATTERN.test(body);

  const shouldShowSymbol =
    options?.shouldShowSymbol ?? currency === CURRENCY.USD;
  const currencyPrefix = shouldShowSymbol
    ? currency === CURRENCY.USD
      ? "$"
      : "₩"
    : "";

  return isNegative && !isZeroBody
    ? `-${currencyPrefix}${body}`
    : `${currencyPrefix}${body}`;
};

/**
 * Formats a percentage rate with explicit `+`/`-` sign and 2 decimal places.
 */
export const formatChangeRate = (
  rate: number | null | undefined,
): string => {
  const bigRate = toBig(rate);
  if (!bigRate) {
    return "-";
  }

  const rounded = bigRate.round(2, Big.roundHalfUp);
  if (rounded.gt(0)) {
    return `+${rounded.toFixed(2)}%`;
  }
  if (rounded.lt(0)) {
    return `${rounded.toFixed(2)}%`;
  }
  return "0.00%";
};

/**
 * Formats a signed price delta (e.g. `+$3.45`, `-1,500`).
 */
export const formatSignedNumber = (
  value: number,
  currency: Currency,
  assetClass: AssetClass,
): string => {
  const bigValue = toBig(value);
  if (!bigValue) {
    return "-";
  }

  const absBody = formatUnsignedPriceBody(
    bigValue.abs(),
    currency,
    assetClass,
  );
  if (ZERO_BODY_PATTERN.test(absBody)) {
    return formatPrice(0, currency, assetClass);
  }

  const formattedAbs = formatPrice(
    bigValue.abs().toNumber(),
    currency,
    assetClass,
  );
  return bigValue.gt(0) ? `+${formattedAbs}` : `-${formattedAbs}`;
};

/**
 * Formats trading turnover in compact Korean (`조`/`억`/`만`) or USD (`B`/`M`/`K`) units.
 */
export const formatTurnover = (
  turnover: number,
  currency: Currency,
): string => {
  const bigTurnover = toBig(turnover);
  if (!bigTurnover || bigTurnover.lt(0)) {
    return "-";
  }

  if (currency === CURRENCY.KRW) {
    if (bigTurnover.gte("1000000000000")) {
      return `${addThousandsCommas(bigTurnover.div("1000000000000").toFixed(1, Big.roundHalfUp))}조`;
    }
    if (bigTurnover.gte("100000000")) {
      return `${addThousandsCommas(bigTurnover.div("100000000").toFixed(0, Big.roundHalfUp))}억`;
    }
    if (bigTurnover.gte("10000")) {
      return `${addThousandsCommas(bigTurnover.div("10000").toFixed(0, Big.roundHalfUp))}만`;
    }
    return `${addThousandsCommas(bigTurnover.toFixed(0, Big.roundHalfUp))}원`;
  }

  if (bigTurnover.gte("1000000000000")) {
    return `$${bigTurnover.div("1000000000000").toFixed(2, Big.roundHalfUp)}T`;
  }
  if (bigTurnover.gte("1000000000")) {
    return `$${bigTurnover.div("1000000000").toFixed(2, Big.roundHalfUp)}B`;
  }
  if (bigTurnover.gte("1000000")) {
    return `$${bigTurnover.div("1000000").toFixed(1, Big.roundHalfUp)}M`;
  }
  if (bigTurnover.gte("1000")) {
    return `$${bigTurnover.div("1000").toFixed(1, Big.roundHalfUp)}K`;
  }
  return `$${bigTurnover.toFixed(0, Big.roundHalfUp)}`;
};

/**
 * Formats share or coin volume in compact, readable notation.
 */
export const formatVolume = (volume: number): string => {
  const bigVolume = toBig(volume);
  if (!bigVolume || bigVolume.lt(0)) {
    return "-";
  }

  if (bigVolume.gte("1000000000")) {
    return `${bigVolume.div("1000000000").toFixed(2, Big.roundHalfUp)}B`;
  }
  if (bigVolume.gte("1000000")) {
    return `${bigVolume.div("1000000").toFixed(2, Big.roundHalfUp)}M`;
  }
  if (bigVolume.gte(1000)) {
    return addThousandsCommas(bigVolume.toFixed(0, Big.roundHalfUp));
  }
  if (bigVolume.eq(0)) {
    return "0";
  }

  const fixed = bigVolume.gte(1)
    ? bigVolume.toFixed(2, Big.roundHalfUp)
    : bigVolume.toFixed(4, Big.roundHalfUp);
  return trimTrailingZeros(fixed, 0);
};

/**
 * Converts a USD price to an integer KRW equivalent string (e.g. `₩192,400`).
 */
export const formatKrwEquivalent = (
  usdPrice: number,
  usdKrwRate: number,
): string => {
  const usd = toBig(usdPrice);
  const rate = toBig(usdKrwRate);

  if (!usd || !rate || usd.lt(0) || rate.lte(0)) {
    return "-";
  }

  const krw = usd.times(rate).toFixed(0, Big.roundHalfUp);
  return `₩${addThousandsCommas(krw)}`;
};
