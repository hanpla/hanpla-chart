"use client";

import { ArrowLeft, Bell, BellRing, GitCompareArrows, Star } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import { ALERT_STATUS } from "@/lib/alerts/schema";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import {
  ASSET_CLASS,
  CURRENCY,
  MARKET_SESSION,
} from "@/lib/market/schema";
import type { AssetSummary } from "@/lib/market/schema";
import { calculateKimchiPremium } from "@/lib/math/decimal";
import {
  formatChangeRate,
  formatKrwEquivalent,
  formatPrice,
  formatSignedNumber,
  formatTurnover,
  formatVolume,
} from "@/lib/math/format-price";
import { useWatchlistStore } from "@/lib/preferences/watchlist-store";
import { cn } from "@/lib/utils";

import { ASSET_CLASS_LABEL, MARKET_SESSION_LABEL } from "../constants";

export type AssetSummaryHeaderProps = {
  symbol: string;
  summary: AssetSummary;
  usdKrwRate: number | null;
};

const HIGH_KIMCHI_PREMIUM_THRESHOLD = 3;

const formatFxRate = (rate: number | null): string => {
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
    return "-";
  }
  return `₩${rate.toLocaleString("ko-KR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

export function AssetSummaryHeaderSkeleton() {
  return (
    <div className="border-b border-terminal-border bg-terminal-panel px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-7 rounded" />
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded" />
          <Skeleton className="h-8 w-28 rounded" />
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-end justify-between gap-4 border-t border-terminal-border-subtle pt-3.5">
        <div className="space-y-1.5">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-3.5 w-32" />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-1">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AssetSummaryHeader({
  symbol,
  summary,
  usdKrwRate,
}: AssetSummaryHeaderProps) {
  const liveQuote = useRealtimeQuoteStore((state) => state.quotes[symbol]);
  const liveUsdKrwRate = useRealtimeQuoteStore((state) => state.usdKrwRate);
  const isWatchlisted = useWatchlistStore((state) =>
    state.symbols.includes(symbol),
  );
  const activeAlertCount = useAlertsStore((state) => {
    let count = 0;
    for (const alert of state.alerts) {
      if (alert.symbol === symbol && alert.status === ALERT_STATUS.ACTIVE) {
        count += 1;
      }
    }
    return count;
  });

  const quote = liveQuote ?? summary.quote;
  const effectiveUsdKrwRate = liveUsdKrwRate ?? usdKrwRate;

  const isPositive = quote.changeRate > 0 || quote.change > 0;
  const isNegative = quote.changeRate < 0 || quote.change < 0;
  const isCrypto = quote.assetClass === ASSET_CLASS.CRYPTO;
  const isUsStock = quote.assetClass === ASSET_CLASS.US_STOCK;

  const hasValidFx =
    typeof effectiveUsdKrwRate === "number" &&
    Number.isFinite(effectiveUsdKrwRate) &&
    effectiveUsdKrwRate > 0;

  const kimchiDetails =
    isCrypto &&
    typeof quote.binanceUsdtPrice === "number" &&
    quote.binanceUsdtPrice > 0 &&
    hasValidFx &&
    effectiveUsdKrwRate !== null
      ? calculateKimchiPremium(
          quote.price,
          quote.binanceUsdtPrice,
          effectiveUsdKrwRate,
        )
      : null;

  const handleToggleWatchlist = () => {
    useWatchlistStore.getState().toggleSymbol(symbol);
  };

  const handleOpenAlertDialog = () => {
    useAlertsStore.getState().openCreateDialog({
      symbol,
      code: quote.code,
      name: quote.name,
      assetClass: quote.assetClass,
      currency: quote.currency,
      currentPrice: quote.price,
    });
  };

  return (
    <section
      aria-label="종목 요약 정보"
      className="border-b border-terminal-border bg-terminal-panel px-4 py-3.5 sm:px-5 sm:py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            asChild
            variant="outline"
            size="icon"
            aria-label="대시보드로 돌아가기"
            className="h-7 w-7 shrink-0 rounded border-terminal-border bg-terminal-surface text-terminal-secondary hover:bg-terminal-elevated hover:text-terminal-primary"
          >
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="truncate text-base font-semibold tracking-[-0.02em] text-terminal-primary sm:text-lg">
                {quote.name}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-terminal-secondary">
                <span>{quote.code}</span>
                <span aria-hidden="true" className="text-terminal-border">
                  ·
                </span>
                <span
                  className={cn(
                    "text-[10px] tracking-wider",
                    isCrypto ? "text-accent/90" : "text-terminal-secondary",
                  )}
                >
                  {ASSET_CLASS_LABEL[quote.assetClass]}
                </span>
                {summary.exchangeName ? (
                  <>
                    <span aria-hidden="true" className="text-terminal-border">
                      ·
                    </span>
                    <span>{summary.exchangeName}</span>
                  </>
                ) : null}
                <span aria-hidden="true" className="text-terminal-border">
                  ·
                </span>
                <span
                  className={cn(
                    quote.marketSession === MARKET_SESSION.PRE ||
                      quote.marketSession === MARKET_SESSION.POST
                      ? "text-accent"
                      : "text-terminal-secondary",
                  )}
                >
                  {MARKET_SESSION_LABEL[quote.marketSession]}
                </span>
              </div>
            </div>

            {quote.englishName && quote.englishName !== quote.name ? (
              <p className="mt-0.5 truncate text-[11px] text-terminal-secondary">
                {quote.englishName}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleWatchlist}
            aria-pressed={isWatchlisted}
            aria-label={
              isWatchlisted
                ? `${quote.name} 관심종목 해제`
                : `${quote.name} 관심종목 추가`
            }
            className={cn(
              "h-8 gap-1.5 rounded",
              isWatchlisted &&
                "border-accent-border bg-accent-subtle text-terminal-primary",
            )}
          >
            <Star
              aria-hidden="true"
              className={cn(
                "h-3.5 w-3.5",
                isWatchlisted
                  ? "fill-accent text-accent"
                  : "text-terminal-secondary",
              )}
            />
            <span>{isWatchlisted ? "관심 등록됨" : "관심 추가"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenAlertDialog}
            aria-label={
              activeAlertCount > 0
                ? `${quote.name} 목표가 알림 설정 (활성 ${activeAlertCount}건)`
                : `${quote.name} 목표가 알림 설정`
            }
            className={cn(
              "h-8 gap-1.5 rounded",
              activeAlertCount > 0 &&
                "border-accent-border bg-accent-subtle text-terminal-primary",
            )}
          >
            {activeAlertCount > 0 ? (
              <BellRing
                aria-hidden="true"
                className="h-3.5 w-3.5 text-accent"
              />
            ) : (
              <Bell
                aria-hidden="true"
                className="h-3.5 w-3.5 text-terminal-secondary"
              />
            )}
            <span>목표가 알림</span>
            {activeAlertCount > 0 ? (
              <span className="rounded-[3px] bg-accent-subtle px-1 py-0.5 font-mono text-[10px] leading-none font-semibold text-accent tabular-nums">
                {activeAlertCount}
              </span>
            ) : null}
          </Button>

          <Button asChild variant="default" size="sm" className="h-8 rounded">
            <Link href={`/compare?symbols=${encodeURIComponent(symbol)}`}>
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              <span>비교 차트에 추가</span>
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-col justify-between gap-4 border-t border-terminal-border-subtle pt-3.5 xl:flex-row xl:items-end">
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-2">
          <div>
            <div className="font-mono text-2xl font-bold leading-none tracking-tight text-terminal-primary tabular-nums sm:text-[28px]">
              {formatPrice(quote.price, quote.currency, quote.assetClass, {
                shouldShowSymbol: true,
              })}
            </div>
            {isUsStock &&
            quote.currency === CURRENCY.USD &&
            hasValidFx &&
            effectiveUsdKrwRate !== null ? (
              <div className="mt-1 font-mono text-[11px] text-terminal-secondary tabular-nums">
                원화 환산 {formatKrwEquivalent(quote.price, effectiveUsdKrwRate)}
              </div>
            ) : null}
          </div>

          <div
            className={cn(
              "inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums",
              isPositive
                ? "text-up"
                : isNegative
                  ? "text-down"
                  : "text-terminal-secondary",
            )}
          >
            {isPositive || isNegative ? (
              <span aria-hidden="true" className="text-[9px]">
                {isPositive ? "▲" : "▼"}
              </span>
            ) : null}
            <span>
              {formatSignedNumber(
                quote.change,
                quote.currency,
                quote.assetClass,
              )}
            </span>
            <span>({formatChangeRate(quote.changeRate)})</span>
          </div>

          {isCrypto ? (
            kimchiDetails ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${quote.code} 김치 프리미엄 상세 보기`}
                    className={cn(
                      "inline-flex cursor-help items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                      kimchiDetails.premiumPercent >=
                        HIGH_KIMCHI_PREMIUM_THRESHOLD
                        ? "border-accent-border bg-accent-subtle text-accent"
                        : kimchiDetails.premiumPercent > 0
                          ? "border-up/30 bg-up-subtle text-up"
                          : kimchiDetails.premiumPercent < 0
                            ? "border-down/30 bg-down-subtle text-down"
                            : "border-terminal-border bg-terminal-surface text-terminal-secondary",
                    )}
                  >
                    <span className="text-terminal-secondary">김프</span>
                    <span>{formatChangeRate(kimchiDetails.premiumPercent)}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="w-60 p-3">
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between border-b border-terminal-border pb-1">
                      <span className="font-semibold text-terminal-primary">
                        {quote.code} 김치 프리미엄
                      </span>
                      <span className="font-mono font-semibold text-terminal-primary tabular-nums">
                        {formatChangeRate(kimchiDetails.premiumPercent)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-terminal-secondary">업비트 원화가</span>
                      <span className="font-mono font-medium text-terminal-primary tabular-nums">
                        {formatPrice(
                          quote.price,
                          CURRENCY.KRW,
                          ASSET_CLASS.CRYPTO,
                          { shouldShowSymbol: true },
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-terminal-secondary">바이낸스 USDT</span>
                      <span className="font-mono font-medium text-terminal-primary tabular-nums">
                        {quote.binanceUsdtPrice !== undefined
                          ? formatPrice(
                              quote.binanceUsdtPrice,
                              CURRENCY.USD,
                              ASSET_CLASS.CRYPTO,
                              { shouldShowSymbol: true },
                            )
                          : "-"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-terminal-secondary">적용 환율</span>
                      <span className="font-mono font-medium text-terminal-primary tabular-nums">
                        {formatFxRate(effectiveUsdKrwRate)}
                      </span>
                    </div>
                  </div>
                </TooltipContent>
              </Tooltip>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-[3px] border border-terminal-border bg-terminal-surface px-2 py-0.5 font-mono text-[11px] text-terminal-secondary tabular-nums">
                <span>김프</span>
                <span>N/A</span>
              </span>
            )
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-4 xl:gap-x-0 xl:divide-x xl:divide-terminal-border-subtle">
          <div className="xl:px-5 xl:first:pl-0 xl:last:pr-0">
            <dt className="text-[11px] text-terminal-secondary">
              {isCrypto ? "고가 (24h)" : "고가"}
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-terminal-primary tabular-nums">
              {formatPrice(quote.high, quote.currency, quote.assetClass, {
                shouldShowSymbol: true,
              })}
            </dd>
          </div>
          <div className="xl:px-5 xl:first:pl-0 xl:last:pr-0">
            <dt className="text-[11px] text-terminal-secondary">
              {isCrypto ? "저가 (24h)" : "저가"}
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-terminal-primary tabular-nums">
              {formatPrice(quote.low, quote.currency, quote.assetClass, {
                shouldShowSymbol: true,
              })}
            </dd>
          </div>
          <div className="xl:px-5 xl:first:pl-0 xl:last:pr-0">
            <dt className="text-[11px] text-terminal-secondary">
              {isCrypto ? "거래량 (24h)" : "거래량"}
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-terminal-primary tabular-nums">
              {formatVolume(quote.volume)}
            </dd>
          </div>
          <div className="xl:px-5 xl:first:pl-0 xl:last:pr-0">
            <dt className="text-[11px] text-terminal-secondary">
              {isCrypto ? "거래대금 (24h)" : "거래대금"}
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-terminal-primary tabular-nums">
              {formatTurnover(quote.turnover, quote.currency)}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
