"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatChangeRate, formatPrice } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

import {
  ASSET_CLASS_BADGE_CLASS,
  ASSET_CLASS_SHORT_LABEL,
} from "../constants";
import type { CompareSeries } from "../schema";

export type CompareSummaryTableProps = {
  series: readonly CompareSeries[];
  colorBySymbol: ReadonlyMap<string, string>;
  hiddenSymbols: ReadonlySet<string>;
  focusedSymbol: string | null;
  onFocusSymbol: (symbol: string | null) => void;
  isLoading: boolean;
};

const getRateToneClass = (rate: number): string => {
  if (rate > 0) {
    return "text-up";
  }
  if (rate < 0) {
    return "text-down";
  }
  return "text-terminal-secondary";
};

const renderDirectionMarker = (rate: number) => {
  if (rate > 0) {
    return (
      <span aria-hidden="true" className="text-[8px] leading-none">
        ▲
      </span>
    );
  }
  if (rate < 0) {
    return (
      <span aria-hidden="true" className="text-[8px] leading-none">
        ▼
      </span>
    );
  }
  return null;
};

export function CompareSummaryTable({
  series,
  colorBySymbol,
  hiddenSymbols,
  focusedSymbol,
  onFocusSymbol,
  isLoading,
}: CompareSummaryTableProps) {
  return (
    <section
      aria-label="비교 종목 수익률 요약 표"
      className="border-t border-terminal-border bg-terminal-panel"
    >
      <div className="flex items-center justify-between border-b border-terminal-border-subtle bg-terminal-surface px-4 py-2 sm:px-5">
        <h2 className="text-xs font-semibold tracking-tight text-terminal-primary">
          성과 요약 비교
        </h2>
        <span className="font-mono text-[10px] text-terminal-secondary tabular-nums">
          행에 마우스를 올려 곡선 강조
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead>
            <tr className="border-b border-terminal-border-subtle bg-terminal-surface/60 text-[10px] font-semibold tracking-[0.06em] text-terminal-secondary uppercase">
              <th scope="col" className="py-2.5 pr-3 pl-4 sm:pl-5">
                종목
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                기간 수익률
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                기준가
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                현재가
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                기간 최고
              </th>
              <th scope="col" className="py-2.5 pr-4 pl-3 text-right sm:pr-5">
                최대 낙폭 (MDD)
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-terminal-border-subtle text-xs">
            {isLoading && series.length === 0 ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  <td className="py-3 pr-3 pl-4 sm:pl-5">
                    <div className="flex items-center gap-2.5">
                      <Skeleton className="h-2.5 w-2.5 rounded-full" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Skeleton className="ml-auto h-4 w-16" />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Skeleton className="ml-auto h-4 w-20" />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Skeleton className="ml-auto h-4 w-20" />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Skeleton className="ml-auto h-4 w-16" />
                  </td>
                  <td className="py-3 pr-4 pl-3 text-right sm:pr-5">
                    <Skeleton className="ml-auto h-4 w-16" />
                  </td>
                </tr>
              ))
            ) : series.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-xs text-terminal-secondary"
                >
                  표시할 비교 데이터가 없습니다.
                </td>
              </tr>
            ) : (
              series.map((item) => {
                const color = colorBySymbol.get(item.symbol) ?? "#E5A93C";
                const isHidden = hiddenSymbols.has(item.symbol);
                const isFocused = focusedSymbol === item.symbol;

                return (
                  <tr
                    key={item.symbol}
                    onMouseEnter={() => onFocusSymbol(item.symbol)}
                    onMouseLeave={() => onFocusSymbol(null)}
                    className={cn(
                      "transition-colors duration-100",
                      isFocused
                        ? "bg-terminal-elevated/80"
                        : "hover:bg-terminal-elevated/45",
                      isHidden && "opacity-45",
                    )}
                  >
                    <td className="py-2.5 pr-3 pl-4 sm:pl-5">
                      <Link
                        href={`/asset/${encodeURIComponent(item.symbol)}`}
                        onFocus={() => onFocusSymbol(item.symbol)}
                        onBlur={() => onFocusSymbol(null)}
                        className="group inline-flex min-w-0 items-center gap-2.5 rounded-[2px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
                      >
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-terminal-primary group-hover:text-accent">
                              {item.name}
                            </span>
                            <Badge
                              variant="default"
                              className={cn(
                                "shrink-0 font-mono text-[9px] font-semibold tracking-wider",
                                ASSET_CLASS_BADGE_CLASS[item.assetClass],
                              )}
                            >
                              {ASSET_CLASS_SHORT_LABEL[item.assetClass]}
                            </Badge>
                            <ArrowUpRight
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0 text-terminal-muted opacity-0 transition-opacity group-hover:opacity-100"
                            />
                          </div>
                          <div className="font-mono text-[10px] text-terminal-secondary">
                            {item.code}
                          </div>
                        </div>
                      </Link>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={cn(
                          "inline-flex items-center justify-end gap-1",
                          getRateToneClass(item.periodReturn),
                        )}
                      >
                        {renderDirectionMarker(item.periodReturn)}
                        <span>{formatChangeRate(item.periodReturn)}</span>
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div className="font-medium text-terminal-primary">
                        {formatPrice(
                          item.basePrice,
                          item.currency,
                          item.assetClass,
                          { shouldShowSymbol: true },
                        )}
                      </div>
                      <div className="text-[10px] text-terminal-secondary">
                        {item.baseDate}
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono font-medium text-terminal-primary tabular-nums">
                      {formatPrice(
                        item.latestPrice,
                        item.currency,
                        item.assetClass,
                        { shouldShowSymbol: true },
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums">
                      <span className={getRateToneClass(item.maxReturn)}>
                        {formatChangeRate(item.maxReturn)}
                      </span>
                    </td>

                    <td className="py-2.5 pr-4 pl-3 text-right font-mono font-medium tabular-nums sm:pr-5">
                      <span
                        className={
                          item.maxDrawdown < 0
                            ? "text-down"
                            : "text-terminal-secondary"
                        }
                      >
                        {formatChangeRate(item.maxDrawdown)}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-terminal-border-subtle bg-terminal-surface/40 px-4 py-2 text-[11px] leading-relaxed text-terminal-secondary sm:px-5">
        * 주말·공휴일 등 휴장일에는 직전 거래일 종가를 이월(Forward-Fill)하여 동일 날짜 축으로 정렬했습니다.
        수익률은 각 자산의 현지 통화(KRW/USD) 기준 종가 대비 누적 변동률이며, 최대 낙폭(MDD)은 선택 기간 내 고점 대비 최대 하락률입니다.
      </div>
    </section>
  );
}
