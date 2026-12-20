"use client";

import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  Plus,
  SearchX,
  Star,
} from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RECOMMENDED_WATCHLIST_SYMBOLS } from "@/lib/market/constants";
import { MARKET_TAB } from "@/lib/preferences/schema";
import type { MarketTab } from "@/lib/preferences/schema";
import { useWatchlistStore } from "@/lib/preferences/watchlist-store";
import { cn } from "@/lib/utils";

import {
  MARKET_SORT_KEY,
  RECOMMENDED_QUICK_ADD_ITEMS,
  SORT_DIRECTION,
} from "../constants";
import type { MarketSortKey, SortDirection } from "../constants";
import { MarketRow } from "./market-row";

export type MarketTableProps = {
  panelId: string;
  activeTab: MarketTab;
  symbols: readonly string[];
  searchQuery: string;
  sortKey: MarketSortKey;
  sortDirection: SortDirection;
  isLoading: boolean;
  isError: boolean;
  totalSnapshotCount: number;
  onSortToggle: (key: MarketSortKey) => void;
  onClearSearch: () => void;
  onRetry: () => void;
};

const SKELETON_ROW_COUNT = 12;

type SortableColumnConfig = {
  key: Exclude<MarketSortKey, typeof MARKET_SORT_KEY.DEFAULT>;
  label: string;
  className?: string;
};

const SORTABLE_COLUMNS: readonly SortableColumnConfig[] = [
  {
    key: MARKET_SORT_KEY.PRICE,
    label: "현재가",
    className: "w-[100px] px-1.5 sm:w-[126px] sm:px-3 md:w-[18%]",
  },
  {
    key: MARKET_SORT_KEY.CHANGE_RATE,
    label: "등락률",
    className: "w-[82px] pl-1 pr-2.5 sm:w-[90px] sm:px-3 md:w-[13%]",
  },
  {
    key: MARKET_SORT_KEY.KIMCHI_PREMIUM,
    label: "김프",
    className: "hidden px-3 sm:table-cell sm:w-[82px] md:w-[12%]",
  },
  {
    key: MARKET_SORT_KEY.TURNOVER,
    label: "거래대금",
    className: "hidden px-3 md:table-cell md:w-[15%]",
  },
] as const;

const getAriaSortValue = (
  columnKey: MarketSortKey,
  activeSortKey: MarketSortKey,
  sortDirection: SortDirection,
): "ascending" | "descending" | "none" => {
  if (activeSortKey !== columnKey) {
    return "none";
  }
  return sortDirection === SORT_DIRECTION.ASC ? "ascending" : "descending";
};

function SortIndicatorIcon({
  isActive,
  direction,
}: {
  isActive: boolean;
  direction: SortDirection;
}) {
  if (!isActive) {
    return (
      <ArrowUpDown
        aria-hidden="true"
        className="h-3 w-3 text-terminal-secondary/60"
      />
    );
  }

  return direction === SORT_DIRECTION.ASC ? (
    <ArrowUp aria-hidden="true" className="h-3 w-3 text-accent" />
  ) : (
    <ArrowDown aria-hidden="true" className="h-3 w-3 text-accent" />
  );
}

function MarketTableSkeletonRows() {
  return (
    <>
      {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <tr
          key={index}
          className="h-[52px] border-b border-terminal-border-subtle last:border-b-0"
        >
          <td className="pl-2 pr-1 py-2 text-center align-middle sm:px-2.5">
            <Skeleton className="mx-auto h-4 w-4 rounded" />
          </td>
          <td className="px-1.5 py-2 align-middle sm:px-3">
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-20 sm:w-28" />
              <Skeleton className="h-3 w-14 sm:w-16" />
            </div>
          </td>
          <td className="px-1.5 py-2 text-right align-middle sm:px-3">
            <Skeleton className="ml-auto h-3.5 w-16 sm:w-20" />
          </td>
          <td className="pl-1 pr-2.5 py-2 text-right align-middle sm:px-3">
            <Skeleton className="ml-auto h-3.5 w-12 sm:w-14" />
          </td>
          <td className="hidden px-3 py-2 text-right align-middle sm:table-cell">
            <Skeleton className="ml-auto h-3.5 w-12" />
          </td>
          <td className="hidden px-3 py-2 text-right align-middle md:table-cell">
            <Skeleton className="ml-auto h-3.5 w-16" />
          </td>
          <td className="hidden px-2 py-2 text-center align-middle sm:table-cell">
            <Skeleton className="mx-auto h-4 w-4 rounded" />
          </td>
        </tr>
      ))}
    </>
  );
}

export function MarketTable({
  panelId,
  activeTab,
  symbols,
  searchQuery,
  sortKey,
  sortDirection,
  isLoading,
  isError,
  totalSnapshotCount,
  onSortToggle,
  onClearSearch,
  onRetry,
}: MarketTableProps) {
  const hasSearchQuery = searchQuery.trim().length > 0;

  const handleQuickAddSingle = (symbol: string) => {
    useWatchlistStore.getState().addSymbols([symbol]);
  };

  const handleQuickAddRecommendedAll = () => {
    useWatchlistStore.getState().addSymbols([...RECOMMENDED_WATCHLIST_SYMBOLS]);
  };

  if (isError && totalSnapshotCount === 0 && !isLoading) {
    return (
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`market-tab-${activeTab}`}
      >
        <EmptyState
          className="rounded-none border-0 bg-transparent"
          icon={<AlertCircle className="h-5 w-5" />}
          title="시세 데이터를 불러오지 못했습니다"
          description="일시적인 네트워크 또는 외부 시세 API 응답 지연이 발생했습니다. 잠시 후 다시 시도해 주세요."
          action={
            <Button type="button" variant="primary" size="sm" onClick={onRetry}>
              다시 시도
            </Button>
          }
        />
      </div>
    );
  }

  if (!isLoading && symbols.length === 0) {
    if (hasSearchQuery) {
      return (
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={`market-tab-${activeTab}`}
        >
          <EmptyState
            className="rounded-none border-0 bg-transparent"
            icon={<SearchX className="h-5 w-5" />}
            title={`"${searchQuery.trim()}" 검색 결과가 없습니다`}
            description="종목명, 영문명 또는 티커 심볼(예: BTC, NVDA, 005930)을 다시 확인해 보세요."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClearSearch}
              >
                검색어 초기화
              </Button>
            }
          />
        </div>
      );
    }

    if (activeTab === MARKET_TAB.WATCHLIST) {
      return (
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={`market-tab-${activeTab}`}
        >
          <EmptyState
            className="rounded-none border-0 bg-transparent"
            icon={<Star className="h-5 w-5 text-accent" />}
            title="아직 등록된 관심종목이 없습니다"
            description="자주 모니터링하는 코인이나 주식을 관심종목에 추가해 한눈에 추적해 보세요."
            action={
              <div className="flex flex-col items-center gap-3">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {RECOMMENDED_QUICK_ADD_ITEMS.map((item) => (
                    <Button
                      key={item.symbol}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleQuickAddSingle(item.symbol)}
                      className="h-8 gap-1.5 rounded border-terminal-border bg-terminal-surface hover:bg-terminal-elevated"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span className="font-medium text-terminal-primary">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-terminal-secondary">
                        {item.subLabel}
                      </span>
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleQuickAddRecommendedAll}
                  className="h-8 px-4"
                >
                  대표 4종목 한 번에 추가
                </Button>
              </div>
            }
          />
        </div>
      );
    }

    return (
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`market-tab-${activeTab}`}
      >
        <EmptyState
          className="rounded-none border-0 bg-transparent"
          icon={<AlertCircle className="h-5 w-5" />}
          title="표시할 종목이 없습니다"
          description="현재 선택한 필터 조건에 해당하는 시세 데이터가 없습니다."
          action={
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              새로고침
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={`market-tab-${activeTab}`}
    >
      <div className="relative overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-left">
          <thead className="border-b border-terminal-border bg-terminal-surface/75 text-[11px] font-medium tracking-tight text-terminal-secondary">
            <tr>
              <th
                scope="col"
                className="relative w-8 pl-2 pr-1 py-2.5 text-center sm:w-10 sm:px-2.5"
              >
                <span className="sr-only">관심종목</span>
                <Star
                  aria-hidden="true"
                  className="mx-auto h-3.5 w-3.5 text-terminal-secondary"
                />
              </th>
              <th scope="col" className="w-auto px-1.5 py-2.5 sm:px-3">
                종목명
              </th>
              {SORTABLE_COLUMNS.map((column) => {
                const isActive = sortKey === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={getAriaSortValue(
                      column.key,
                      sortKey,
                      sortDirection,
                    )}
                    className={cn(
                      "py-2.5 text-right whitespace-nowrap",
                      column.className,
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSortToggle(column.key)}
                      className={cn(
                        "inline-flex cursor-pointer items-center justify-end gap-1 rounded px-1 py-0.5 transition-colors duration-150 hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                        isActive && "font-semibold text-terminal-primary",
                      )}
                    >
                      <span>{column.label}</span>
                      <SortIndicatorIcon
                        isActive={isActive}
                        direction={sortDirection}
                      />
                    </button>
                  </th>
                );
              })}
              <th
                scope="col"
                className="relative hidden w-11 px-2 py-2.5 text-center sm:table-cell"
              >
                <span className="sr-only">목표가 알림</span>
                <Bell
                  aria-hidden="true"
                  className="mx-auto h-3.5 w-3.5 text-terminal-secondary"
                />
              </th>
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              <MarketTableSkeletonRows />
            ) : (
              symbols.map((symbol) => (
                <MarketRow key={symbol} symbol={symbol} />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
