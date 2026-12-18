"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ASSET_CLASS, CURRENCY } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import { formatChangeRate, formatPrice } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

import { getKimchiPremiumDetails } from "../lib/kimchi-premium";

export type KimchiPremiumCellProps = {
  quote: UnifiedQuote;
  usdKrwRate: number | null;
};

const formatFxRate = (usdKrwRate: number | null): string => {
  if (
    typeof usdKrwRate !== "number" ||
    !Number.isFinite(usdKrwRate) ||
    usdKrwRate <= 0
  ) {
    return "-";
  }

  return `₩${usdKrwRate.toLocaleString("ko-KR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatKrwDiff = (diffKrw: number | null): string => {
  if (typeof diffKrw !== "number" || !Number.isFinite(diffKrw)) {
    return "-";
  }

  const formattedAbs = formatPrice(
    Math.abs(diffKrw),
    CURRENCY.KRW,
    ASSET_CLASS.CRYPTO,
    { shouldShowSymbol: true },
  );

  if (diffKrw > 0) {
    return `+${formattedAbs}`;
  }
  if (diffKrw < 0) {
    return `-${formattedAbs}`;
  }
  return formattedAbs;
};

export function KimchiPremiumCell({
  quote,
  usdKrwRate,
}: KimchiPremiumCellProps) {
  const details = getKimchiPremiumDetails(quote, usdKrwRate);

  if (!details.isCrypto) {
    return (
      <span className="font-mono text-xs text-terminal-secondary tabular-nums">
        -
      </span>
    );
  }

  if (!details.isAvailable || details.premiumPercent === null) {
    return (
      <span className="font-mono text-xs text-terminal-secondary tabular-nums">
        N/A
      </span>
    );
  }

  const isPositive = details.premiumPercent > 0;
  const isNegative = details.premiumPercent < 0;
  const formattedRate = formatChangeRate(details.premiumPercent);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`${quote.name} 김치 프리미엄 ${formattedRate} 상세 보기`}
          className={cn(
            "inline-flex cursor-help items-center justify-end rounded-[3px] px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
            details.isHighPremium
              ? "border border-accent-border bg-accent-subtle text-accent"
              : isPositive
                ? "text-up hover:bg-terminal-elevated"
                : isNegative
                  ? "text-down hover:bg-terminal-elevated"
                  : "text-terminal-secondary hover:bg-terminal-elevated",
          )}
        >
          {formattedRate}
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="w-64 p-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between border-b border-terminal-border pb-1.5">
            <span className="text-[11px] font-semibold text-terminal-primary">
              {quote.code} 김치 프리미엄 상세
            </span>
            <span
              className={cn(
                "font-mono text-[11px] font-semibold tabular-nums",
                isPositive
                  ? "text-up"
                  : isNegative
                    ? "text-down"
                    : "text-terminal-secondary",
              )}
            >
              {formattedRate}
            </span>
          </div>

          <dl className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-terminal-secondary">업비트 원화가</dt>
              <dd className="font-mono font-medium text-terminal-primary tabular-nums">
                {formatPrice(quote.price, CURRENCY.KRW, ASSET_CLASS.CRYPTO, {
                  shouldShowSymbol: true,
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-terminal-secondary">바이낸스 USDT가</dt>
              <dd className="font-mono font-medium text-terminal-primary tabular-nums">
                {quote.binanceUsdtPrice !== undefined
                  ? formatPrice(
                      quote.binanceUsdtPrice,
                      CURRENCY.USD,
                      ASSET_CLASS.CRYPTO,
                      { shouldShowSymbol: true },
                    )
                  : "-"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-terminal-secondary">적용 환율 (USD/KRW)</dt>
              <dd className="font-mono font-medium text-terminal-primary tabular-nums">
                {formatFxRate(usdKrwRate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-terminal-secondary">원화 환산가</dt>
              <dd className="font-mono font-medium text-terminal-primary tabular-nums">
                {details.globalKrwPrice !== null
                  ? formatPrice(
                      details.globalKrwPrice,
                      CURRENCY.KRW,
                      ASSET_CLASS.CRYPTO,
                      { shouldShowSymbol: true },
                    )
                  : "-"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-terminal-border pt-1">
              <dt className="text-terminal-secondary">원화 차액</dt>
              <dd
                className={cn(
                  "font-mono font-semibold tabular-nums",
                  (details.diffKrw ?? 0) > 0
                    ? "text-up"
                    : (details.diffKrw ?? 0) < 0
                      ? "text-down"
                      : "text-terminal-primary",
                )}
              >
                {formatKrwDiff(details.diffKrw)}
              </dd>
            </div>
          </dl>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
