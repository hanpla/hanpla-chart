"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { REALTIME_CONNECTION_STATUS } from "@/lib/market/realtime-types";
import type {
  RealtimeConnectionStatus,
  RealtimeOrderbookSnapshot,
} from "@/lib/market/realtime-types";
import type { AssetClass, Currency } from "@/lib/market/schema";
import { calculateSpread } from "@/lib/math/decimal";
import { formatPrice, formatVolume } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

const ORDERBOOK_DISPLAY_LEVELS = 10;

export type OrderbookPanelProps = {
  orderbook: RealtimeOrderbookSnapshot | undefined;
  currency: Currency;
  assetClass: AssetClass;
  connectionStatus?: RealtimeConnectionStatus;
  className?: string;
};

type OrderbookRowItem = {
  price: number;
  size: number;
};

const formatOrderSize = (size: number): string => {
  if (!Number.isFinite(size) || size < 0) {
    return "-";
  }
  if (size === 0) {
    return "0";
  }
  if (size >= 0.0001) {
    return formatVolume(size);
  }
  return size.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
};

const formatSpreadPercent = (spreadPercent: number): string => {
  if (!Number.isFinite(spreadPercent) || spreadPercent < 0) {
    return "-";
  }
  if (spreadPercent > 0 && spreadPercent < 0.01) {
    return `${spreadPercent.toFixed(3)}%`;
  }
  return `${spreadPercent.toFixed(2)}%`;
};

const clampRatio = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
};

export type OrderbookPanelSkeletonProps = {
  className?: string;
};

export function OrderbookPanelSkeleton({
  className,
}: OrderbookPanelSkeletonProps) {
  return (
    <div
      aria-label="호가창 로딩 중"
      className={cn("flex h-[472px] flex-col justify-between", className)}
    >
      <div className="flex items-center justify-between border-b border-terminal-border px-3 py-2 text-[11px] font-medium text-terminal-secondary">
        <span>호가 ({ORDERBOOK_DISPLAY_LEVELS}단)</span>
        <span>잔량</span>
      </div>

      <div className="flex-1 divide-y divide-terminal-border/30 px-3 py-1.5">
        {Array.from({ length: ORDERBOOK_DISPLAY_LEVELS }).map((_, idx) => (
          <div
            key={`ask-skeleton-${idx}`}
            className="flex h-[18px] items-center justify-between"
          >
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-y border-terminal-border bg-terminal-bg/70 px-3 py-1.5">
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-3 w-24" />
      </div>

      <div className="flex-1 divide-y divide-terminal-border/30 px-3 py-1.5">
        {Array.from({ length: ORDERBOOK_DISPLAY_LEVELS }).map((_, idx) => (
          <div
            key={`bid-skeleton-${idx}`}
            className="flex h-[18px] items-center justify-between"
          >
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>

      <div className="border-t border-terminal-border bg-terminal-bg/40 px-3 py-2.5">
        <Skeleton className="mb-1.5 h-1.5 w-full rounded-full" />
        <div className="flex items-center justify-between">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
    </div>
  );
}

export function OrderbookPanel({
  orderbook,
  currency,
  assetClass,
  connectionStatus,
  className,
}: OrderbookPanelProps) {
  if (!orderbook || orderbook.units.length === 0) {
    return (
      <div className={cn("relative", className)}>
        <OrderbookPanelSkeleton />
        <div className="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center">
          <span className="rounded border border-terminal-border bg-terminal-bg/90 px-2.5 py-1 text-[11px] text-terminal-secondary">
            {connectionStatus === REALTIME_CONNECTION_STATUS.OFFLINE
              ? "네트워크 오프라인 — 호가 대기 중"
              : "실시간 호가 데이터를 수신하고 있습니다..."}
          </span>
        </div>
      </div>
    );
  }

  const visibleUnits = orderbook.units.slice(0, ORDERBOOK_DISPLAY_LEVELS);

  const asks: OrderbookRowItem[] = visibleUnits
    .filter((unit) => unit.askPrice > 0)
    .map((unit) => ({ price: unit.askPrice, size: unit.askSize }))
    .sort((a, b) => a.price - b.price)
    .reverse();

  const bids: OrderbookRowItem[] = visibleUnits
    .filter((unit) => unit.bidPrice > 0)
    .map((unit) => ({ price: unit.bidPrice, size: unit.bidSize }))
    .sort((a, b) => b.price - a.price);

  let maxLevelSize = 0;
  for (const row of asks) {
    if (row.size > maxLevelSize) {
      maxLevelSize = row.size;
    }
  }
  for (const row of bids) {
    if (row.size > maxLevelSize) {
      maxLevelSize = row.size;
    }
  }

  const bestAsk = asks[asks.length - 1]?.price ?? 0;
  const bestBid = bids[0]?.price ?? 0;
  const spreadResult =
    bestAsk > 0 && bestBid > 0 ? calculateSpread(bestAsk, bestBid) : null;

  const totalAskSize = Math.max(0, orderbook.totalAskSize);
  const totalBidSize = Math.max(0, orderbook.totalBidSize);
  const combinedSize = totalAskSize + totalBidSize;
  const askPressureRatio =
    combinedSize > 0 ? clampRatio(totalAskSize / combinedSize) : 0.5;
  const bidPressureRatio =
    combinedSize > 0 ? clampRatio(totalBidSize / combinedSize) : 0.5;
  const askPressurePct = Math.round(askPressureRatio * 100);
  const bidPressurePct = 100 - askPressurePct;

  return (
    <div
      aria-label="실시간 호가창"
      className={cn("flex h-[472px] flex-col justify-between", className)}
    >
      <div className="flex items-center justify-between border-b border-terminal-border px-3 py-2 text-[11px] font-medium text-terminal-secondary">
        <span>호가 ({currency})</span>
        <span>잔량</span>
      </div>

      {/* Asks: highest price at top down to best ask right above spread */}
      <div
        role="list"
        aria-label="매도 호가 목록"
        className="flex flex-1 flex-col justify-end overflow-hidden py-0.5"
      >
        {asks.map((level) => {
          const ratio =
            maxLevelSize > 0 ? clampRatio(level.size / maxLevelSize) : 0;

          return (
            <div
              key={`ask-${level.price}`}
              role="listitem"
              className="relative flex h-[19px] items-center justify-between overflow-hidden px-3"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-[1px] right-0 w-full bg-down-subtle transition-transform duration-150 will-change-transform"
                style={{
                  transform: `scaleX(${ratio})`,
                  transformOrigin: "right center",
                }}
              />
              <div className="relative z-10 flex items-center gap-1.5">
                <span className="text-[10px] font-medium text-down">매도</span>
                <span className="font-mono text-xs font-medium text-down tabular-nums">
                  {formatPrice(level.price, currency, assetClass, {
                    shouldShowSymbol: false,
                  })}
                </span>
              </div>
              <span className="relative z-10 font-mono text-xs text-terminal-primary tabular-nums">
                {formatOrderSize(level.size)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Best Ask / Bid Spread Strip */}
      <div className="flex items-center justify-between border-y border-terminal-border bg-terminal-bg/80 px-3 py-1.5 text-[11px]">
        <span className="font-medium text-terminal-secondary">스프레드</span>
        <span className="font-mono font-medium text-terminal-primary tabular-nums">
          {spreadResult
            ? `${formatPrice(spreadResult.spread, currency, assetClass, {
                shouldShowSymbol: true,
              })} (${formatSpreadPercent(spreadResult.spreadPercent)})`
            : "-"}
        </span>
      </div>

      {/* Bids: best bid right below spread down to lowest bid */}
      <div
        role="list"
        aria-label="매수 호가 목록"
        className="flex flex-1 flex-col justify-start overflow-hidden py-0.5"
      >
        {bids.map((level) => {
          const ratio =
            maxLevelSize > 0 ? clampRatio(level.size / maxLevelSize) : 0;

          return (
            <div
              key={`bid-${level.price}`}
              role="listitem"
              className="relative flex h-[19px] items-center justify-between overflow-hidden px-3"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-[1px] right-0 w-full bg-up-subtle transition-transform duration-150 will-change-transform"
                style={{
                  transform: `scaleX(${ratio})`,
                  transformOrigin: "right center",
                }}
              />
              <div className="relative z-10 flex items-center gap-1.5">
                <span className="text-[10px] font-medium text-up">매수</span>
                <span className="font-mono text-xs font-medium text-up tabular-nums">
                  {formatPrice(level.price, currency, assetClass, {
                    shouldShowSymbol: false,
                  })}
                </span>
              </div>
              <span className="relative z-10 font-mono text-xs text-terminal-primary tabular-nums">
                {formatOrderSize(level.size)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Total Ask vs Bid Summary Bar */}
      <div className="border-t border-terminal-border bg-terminal-bg/50 px-3 py-2">
        <div
          aria-label={`매도 총잔량 ${askPressurePct}% 대 매수 총잔량 ${bidPressurePct}%`}
          className="relative mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-terminal-elevated"
        >
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-full bg-down transition-transform duration-150 will-change-transform"
            style={{
              transform: `scaleX(${askPressureRatio})`,
              transformOrigin: "left center",
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-full bg-up transition-transform duration-150 will-change-transform"
            style={{
              transform: `scaleX(${bidPressureRatio})`,
              transformOrigin: "right center",
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex items-center gap-1">
            <span className="font-medium text-down">매도</span>
            <span className="font-mono text-terminal-primary">
              {formatVolume(totalAskSize)}
            </span>
            <span className="text-terminal-secondary">({askPressurePct}%)</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-terminal-secondary">({bidPressurePct}%)</span>
            <span className="font-mono text-terminal-primary">
              {formatVolume(totalBidSize)}
            </span>
            <span className="font-medium text-up">매수</span>
          </div>
        </div>
      </div>
    </div>
  );
}
