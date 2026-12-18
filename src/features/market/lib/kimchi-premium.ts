import { ASSET_CLASS } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import { calculateKimchiPremium } from "@/lib/math/decimal";

export const HIGH_KIMCHI_PREMIUM_THRESHOLD = 3;

export type KimchiPremiumDetails = {
  isCrypto: boolean;
  isAvailable: boolean;
  premiumPercent: number | null;
  globalKrwPrice: number | null;
  diffKrw: number | null;
  isHighPremium: boolean;
};

const isPositiveFinite = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * Computes Kimchi Premium percentage and KRW conversion details for a quote.
 */
export const getKimchiPremiumDetails = (
  quote: UnifiedQuote,
  usdKrwRate: number | null,
): KimchiPremiumDetails => {
  if (quote.assetClass !== ASSET_CLASS.CRYPTO) {
    return {
      isCrypto: false,
      isAvailable: false,
      premiumPercent: null,
      globalKrwPrice: null,
      diffKrw: null,
      isHighPremium: false,
    };
  }

  if (
    !isPositiveFinite(quote.binanceUsdtPrice) ||
    !isPositiveFinite(usdKrwRate)
  ) {
    return {
      isCrypto: true,
      isAvailable: false,
      premiumPercent: null,
      globalKrwPrice: null,
      diffKrw: null,
      isHighPremium: false,
    };
  }

  const calculated = calculateKimchiPremium(
    quote.price,
    quote.binanceUsdtPrice,
    usdKrwRate,
  );

  if (!calculated) {
    return {
      isCrypto: true,
      isAvailable: false,
      premiumPercent: null,
      globalKrwPrice: null,
      diffKrw: null,
      isHighPremium: false,
    };
  }

  return {
    isCrypto: true,
    isAvailable: true,
    premiumPercent: calculated.premiumPercent,
    globalKrwPrice: calculated.globalKrwPrice,
    diffKrw: calculated.diffKrw,
    isHighPremium: calculated.premiumPercent >= HIGH_KIMCHI_PREMIUM_THRESHOLD,
  };
};
