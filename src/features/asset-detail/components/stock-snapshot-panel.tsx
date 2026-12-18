"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CLASS, MARKET_SESSION } from "@/lib/market/schema";
import type {
  AssetSummary,
  MarketSession,
  PeriodReturns,
} from "@/lib/market/schema";
import {
  formatChangeRate,
  formatPrice,
  formatTurnover,
} from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

export type StockSnapshotPanelProps = {
  summary: AssetSummary;
  className?: string;
};

const STOCK_SESSION_BADGE_LABEL: Record<MarketSession, string> = {
  [MARKET_SESSION.OPEN]: "정규장",
  [MARKET_SESSION.PRE]: "프리마켓",
  [MARKET_SESSION.POST]: "애프터마켓",
  [MARKET_SESSION.CLOSED]: "휴장",
  [MARKET_SESSION.ALWAYS]: "정규장",
};

const PERIOD_RETURN_ITEMS: readonly {
  key: keyof PeriodReturns;
  label: string;
}[] = [
  { key: "w1", label: "1주" },
  { key: "m1", label: "1개월" },
  { key: "m3", label: "3개월" },
  { key: "ytd", label: "YTD" },
  { key: "y1", label: "1년" },
];

const formatPeRatio = (value: number | undefined): string => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return "-";
  }
  return `${value.toFixed(2)}배`;
};

const formatDividendYield = (value: number | undefined): string => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return "-";
  }
  return `${value.toFixed(2)}%`;
};

const computeFiftyTwoWeekPosition = (
  price: number,
  low: number | undefined,
  high: number | undefined,
): number | null => {
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    typeof low !== "number" ||
    !Number.isFinite(low) ||
    typeof high !== "number" ||
    !Number.isFinite(high) ||
    high <= low
  ) {
    return null;
  }

  const ratio = ((price - low) / (high - low)) * 100;
  return Math.min(100, Math.max(0, ratio));
};

export type StockSnapshotPanelSkeletonProps = {
  className?: string;
};

export function StockSnapshotPanelSkeleton({
  className,
}: StockSnapshotPanelSkeletonProps) {
  return (
    <aside
      aria-label="종목 스냅샷 로딩 중"
      className={cn(
        "flex flex-col justify-between bg-terminal-panel lg:min-h-[517px]",
        className,
      )}
    >
      <div>
        <div className="flex items-center justify-between border-b border-terminal-border bg-terminal-surface px-4 py-2.5">
          <div className="space-y-1">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>

        <div className="divide-y divide-terminal-border-subtle border-b border-terminal-border">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={`stat-skeleton-${idx}`}
              className="flex items-center justify-between px-4 py-3"
            >
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>

        <div className="border-b border-terminal-border px-4 py-3.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-1.5 w-full rounded-none" />
          <div className="mt-2 flex justify-between">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      </div>

      <div className="border-t border-terminal-border bg-terminal-surface/50">
        <div className="px-4 py-2">
          <Skeleton className="h-3 w-20" />
        </div>
        <div className="grid grid-cols-5 divide-x divide-terminal-border-subtle border-t border-terminal-border-subtle">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={`ret-skeleton-${idx}`} className="space-y-1.5 px-2 py-2.5">
              <Skeleton className="mx-auto h-2.5 w-8" />
              <Skeleton className="mx-auto h-3.5 w-10" />
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

export function StockSnapshotPanel({
  summary,
  className,
}: StockSnapshotPanelProps) {
  const { quote } = summary;
  const isUsStock = quote.assetClass === ASSET_CLASS.US_STOCK;

  const sessionLabel = STOCK_SESSION_BADGE_LABEL[quote.marketSession];
  const exchangeLabel =
    summary.exchangeName ?? (isUsStock ? "US Market" : "KRX");
  const timezoneLabel =
    summary.timezone ?? (isUsStock ? "America/New_York" : "Asia/Seoul");

  const isOpenSession = quote.marketSession === MARKET_SESSION.OPEN;
  const isExtendedSession =
    quote.marketSession === MARKET_SESSION.PRE ||
    quote.marketSession === MARKET_SESSION.POST;

  const marketCapFormatted =
    typeof summary.marketCap === "number" &&
    Number.isFinite(summary.marketCap) &&
    summary.marketCap > 0
      ? formatTurnover(summary.marketCap, quote.currency)
      : "-";

  const openPriceFormatted =
    typeof summary.openPrice === "number" &&
    Number.isFinite(summary.openPrice) &&
    summary.openPrice > 0
      ? formatPrice(summary.openPrice, quote.currency, quote.assetClass, {
          shouldShowSymbol: true,
        })
      : "-";

  const prevCloseFormatted =
    Number.isFinite(quote.prevClose) && quote.prevClose > 0
      ? formatPrice(quote.prevClose, quote.currency, quote.assetClass, {
          shouldShowSymbol: true,
        })
      : "-";

  const fiftyTwoWeekPct = computeFiftyTwoWeekPosition(
    quote.price,
    summary.fiftyTwoWeekLow,
    summary.fiftyTwoWeekHigh,
  );
  const hasFiftyTwoWeekRange =
    fiftyTwoWeekPct !== null &&
    typeof summary.fiftyTwoWeekLow === "number" &&
    typeof summary.fiftyTwoWeekHigh === "number";

  const statItems: readonly { label: string; value: string }[] = [
    { label: "시가총액", value: marketCapFormatted },
    { label: "시가", value: openPriceFormatted },
    { label: "전일 종가", value: prevCloseFormatted },
    { label: "PER", value: formatPeRatio(summary.trailingPE) },
    { label: "배당수익률", value: formatDividendYield(summary.dividendYield) },
  ];

  return (
    <aside
      aria-label="종목 스냅샷 및 기간별 수익률"
      className={cn(
        "flex flex-col justify-between bg-terminal-panel lg:min-h-[517px]",
        className,
      )}
    >
      <div>
        {/* Market Status Header */}
        <div className="flex items-start justify-between gap-2 border-b border-terminal-border bg-terminal-surface px-4 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold tracking-tight text-terminal-primary">
                시장 스냅샷
              </h2>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium leading-none",
                  isOpenSession
                    ? "border-terminal-border bg-terminal-elevated text-terminal-primary"
                    : isExtendedSession
                      ? "border-accent-border bg-accent-subtle text-accent"
                      : "border-terminal-border bg-terminal-bg text-terminal-secondary",
                )}
              >
                {isOpenSession ? (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                  />
                ) : null}
                <span>{sessionLabel}</span>
              </span>
            </div>
            <p className="mt-1 truncate font-mono text-[10px] text-terminal-secondary">
              {exchangeLabel} · {timezoneLabel}
            </p>
          </div>

          <span
            title="30초 주기 스냅샷 갱신"
            className="shrink-0 font-mono text-[10px] tracking-tight text-terminal-secondary"
          >
            30s SNAP
          </span>
        </div>

        {/* Key Stats Ledger */}
        <dl
          aria-label="핵심 지표"
          className="divide-y divide-terminal-border-subtle border-b border-terminal-border"
        >
          {statItems.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <dt className="text-xs text-terminal-secondary">{item.label}</dt>
              <dd className="font-mono text-xs font-semibold text-terminal-primary tabular-nums">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        {/* 52-Week Price Range Meter */}
        <div className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-terminal-secondary">
              52주 가격 범위
            </span>
            {hasFiftyTwoWeekRange ? (
              <span className="font-mono text-[11px] font-medium text-terminal-primary tabular-nums">
                {fiftyTwoWeekPct.toFixed(1)}%
              </span>
            ) : (
              <span className="font-mono text-[11px] text-terminal-secondary">
                -
              </span>
            )}
          </div>

          {hasFiftyTwoWeekRange &&
          summary.fiftyTwoWeekLow !== undefined &&
          summary.fiftyTwoWeekHigh !== undefined ? (
            <>
              <div
                role="meter"
                aria-label="52주 가격 범위 내 현재가 위치"
                aria-valuemin={summary.fiftyTwoWeekLow}
                aria-valuemax={summary.fiftyTwoWeekHigh}
                aria-valuenow={Math.min(
                  summary.fiftyTwoWeekHigh,
                  Math.max(
                    summary.fiftyTwoWeekLow,
                    Number(quote.price.toFixed(2)),
                  ),
                )}
                aria-valuetext={`${formatPrice(
                  quote.price,
                  quote.currency,
                  quote.assetClass,
                  { shouldShowSymbol: true },
                )} (${fiftyTwoWeekPct.toFixed(1)}%)`}
                className="relative mt-3 h-1.5 w-full bg-terminal-elevated"
              >
                <div className="relative h-full w-full overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-full bg-accent/70"
                    style={{
                      transform: `scaleX(${fiftyTwoWeekPct / 100})`,
                      transformOrigin: "left center",
                    }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 bg-terminal-primary"
                  style={{ left: `${fiftyTwoWeekPct.toFixed(2)}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                <div>
                  <span className="text-terminal-secondary">최저 </span>
                  <span className="font-mono font-medium text-terminal-primary">
                    {formatPrice(
                      summary.fiftyTwoWeekLow,
                      quote.currency,
                      quote.assetClass,
                      { shouldShowSymbol: true },
                    )}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-terminal-secondary">최고 </span>
                  <span className="font-mono font-medium text-terminal-primary">
                    {formatPrice(
                      summary.fiftyTwoWeekHigh,
                      quote.currency,
                      quote.assetClass,
                      { shouldShowSymbol: true },
                    )}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <p className="mt-2 text-xs text-terminal-secondary">
              52주 최고/최저가 정보가 제공되지 않았습니다.
            </p>
          )}
        </div>
      </div>

      {/* Period Returns Hairline Strip */}
      <div className="border-t border-terminal-border bg-terminal-surface/50">
        <div className="px-4 py-2">
          <h3 className="text-[11px] font-medium text-terminal-secondary">
            기간별 수익률
          </h3>
        </div>
        <div className="grid grid-cols-5 divide-x divide-terminal-border-subtle border-t border-terminal-border-subtle">
          {PERIOD_RETURN_ITEMS.map((item) => {
            const returnVal = summary.periodReturns?.[item.key] ?? null;
            const isValid =
              typeof returnVal === "number" && Number.isFinite(returnVal);
            const isPositive = isValid && returnVal > 0;
            const isNegative = isValid && returnVal < 0;

            return (
              <div
                key={item.key}
                className="flex min-w-0 flex-col items-center px-1 py-2.5 text-center"
              >
                <div className="text-[10px] text-terminal-secondary">
                  {item.label}
                </div>
                <div
                  className={cn(
                    "mt-1 max-w-full truncate font-mono text-[11px] font-semibold tabular-nums",
                    isPositive
                      ? "text-up"
                      : isNegative
                        ? "text-down"
                        : "text-terminal-secondary",
                  )}
                >
                  {isValid ? formatChangeRate(returnVal) : "-"}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
