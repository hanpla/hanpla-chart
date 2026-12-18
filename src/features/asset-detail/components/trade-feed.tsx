"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { REALTIME_CONNECTION_STATUS } from "@/lib/market/realtime-types";
import type {
  RealtimeConnectionStatus,
  RealtimeTradeItem,
} from "@/lib/market/realtime-types";
import type { AssetClass, Currency } from "@/lib/market/schema";
import { formatPrice, formatVolume } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

const MAX_DISPLAY_TRADES = 40;

export type TradeFeedProps = {
  trades: readonly RealtimeTradeItem[];
  currency: Currency;
  assetClass: AssetClass;
  connectionStatus?: RealtimeConnectionStatus;
  className?: string;
};

const formatTradeTime = (timestampMs: number): string => {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
    return "--:--:--";
  }
  const date = new Date(timestampMs);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
};

const formatTradeVolume = (volume: number): string => {
  if (!Number.isFinite(volume) || volume < 0) {
    return "-";
  }
  if (volume === 0) {
    return "0";
  }
  if (volume >= 0.0001) {
    return formatVolume(volume);
  }
  return volume.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
};

export type TradeFeedSkeletonProps = {
  className?: string;
};

export function TradeFeedSkeleton({ className }: TradeFeedSkeletonProps) {
  return (
    <div
      aria-label="실시간 체결 내역 로딩 중"
      className={cn("flex h-[472px] flex-col", className)}
    >
      <div className="grid grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)_52px] border-b border-terminal-border px-3 py-2 text-[11px] font-medium text-terminal-secondary">
        <span>시각</span>
        <span className="text-right">체결가</span>
        <span className="text-right">체결량</span>
        <span className="text-right">구분</span>
      </div>
      <div className="flex-1 space-y-2.5 overflow-hidden px-3 py-2.5">
        {Array.from({ length: 14 }).map((_, idx) => (
          <div
            key={`trade-skeleton-${idx}`}
            className="grid grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)_52px] items-center gap-2"
          >
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="ml-auto h-3.5 w-20" />
            <Skeleton className="ml-auto h-3.5 w-16" />
            <Skeleton className="ml-auto h-4 w-10 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TradeFeed({
  trades,
  currency,
  assetClass,
  connectionStatus,
  className,
}: TradeFeedProps) {
  if (trades.length === 0) {
    return (
      <div className={cn("relative", className)}>
        <TradeFeedSkeleton />
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
          <span className="rounded border border-terminal-border bg-terminal-bg/90 px-2.5 py-1 text-[11px] text-terminal-secondary">
            {connectionStatus === REALTIME_CONNECTION_STATUS.OFFLINE
              ? "네트워크 오프라인 — 체결 대기 중"
              : "실시간 체결 내역을 수신하고 있습니다..."}
          </span>
        </div>
      </div>
    );
  }

  const visibleTrades = trades.slice(0, MAX_DISPLAY_TRADES);

  return (
    <div
      aria-label="실시간 체결 내역"
      className={cn("h-[472px] overflow-y-auto", className)}
    >
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 border-b border-terminal-border bg-terminal-panel text-[11px] font-medium text-terminal-secondary">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              체결 시각
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              체결가
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              체결량
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              구분
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-terminal-border/40">
          {visibleTrades.map((trade) => {
            const isBid = trade.side === "BID";

            return (
              <tr
                key={trade.id}
                className="transition-colors hover:bg-terminal-elevated/45"
              >
                <td className="px-3 py-1.5 font-mono text-[11px] text-terminal-secondary tabular-nums">
                  {formatTradeTime(trade.timestamp)}
                </td>
                <td
                  className={cn(
                    "px-2 py-1.5 text-right font-mono font-medium tabular-nums",
                    isBid ? "text-up" : "text-down",
                  )}
                >
                  {formatPrice(trade.price, currency, assetClass, {
                    shouldShowSymbol: false,
                  })}
                </td>
                <td className="px-2 py-1.5 text-right font-mono text-terminal-primary tabular-nums">
                  {formatTradeVolume(trade.volume)}
                </td>
                <td className="px-3 py-1.5 text-right">
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                      isBid
                        ? "bg-up-subtle text-up"
                        : "bg-down-subtle text-down",
                    )}
                  >
                    <span aria-hidden="true">{isBid ? "▲" : "▼"}</span>
                    <span>{isBid ? "매수" : "매도"}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
