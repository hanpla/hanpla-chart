"use client";

import { RotateCw, Search, X } from "lucide-react";
import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import type { MarketTab } from "@/lib/preferences/schema";
import { cn } from "@/lib/utils";

import { MARKET_TAB_ITEMS } from "../constants";
import type { MarketTabCounts } from "../hooks/use-market-filters";

export type MarketToolbarProps = {
  activeTab: MarketTab;
  onTabChange: (tab: MarketTab) => void;
  tabCounts: MarketTabCounts;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  panelId: string;
};

export function MarketToolbar({
  activeTab,
  onTabChange,
  tabCounts,
  searchQuery,
  onSearchChange,
  onRefresh,
  isRefreshing,
  panelId,
}: MarketToolbarProps) {
  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % MARKET_TAB_ITEMS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + MARKET_TAB_ITEMS.length) % MARKET_TAB_ITEMS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = MARKET_TAB_ITEMS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetTab = MARKET_TAB_ITEMS[nextIndex];
      onTabChange(targetTab.value);
      const buttonEl = document.getElementById(`market-tab-${targetTab.value}`);
      buttonEl?.focus();
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-terminal-border bg-terminal-panel p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="자산군 필터"
          className="flex items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] lg:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          {MARKET_TAB_ITEMS.map((tab, index) => {
            const isSelected = activeTab === tab.value;
            const count = tabCounts[tab.value];

            return (
              <button
                key={tab.value}
                id={`market-tab-${tab.value}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => onTabChange(tab.value)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60",
                  isSelected
                    ? "border-terminal-border bg-terminal-elevated text-terminal-primary"
                    : "border-transparent bg-transparent text-terminal-secondary hover:bg-terminal-elevated/50 hover:text-terminal-primary",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] leading-none tabular-nums",
                    isSelected
                      ? "bg-terminal-panel text-terminal-primary"
                      : "bg-terminal-elevated/70 text-terminal-secondary",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-initial">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-terminal-secondary"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              aria-label="종목명 또는 티커 검색"
              placeholder="종목명, 티커 검색 (BTC, NVDA, 삼성)"
              className="h-8 w-full rounded-md border border-terminal-border bg-terminal-bg pr-7 pl-8 text-xs text-terminal-primary placeholder:text-terminal-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="검색어 지우기"
                className="absolute top-1/2 right-1.5 inline-flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-terminal-secondary hover:bg-terminal-elevated hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[11px] text-terminal-secondary xl:inline">
              코인: 실시간 WS · 주식: 30초 스냅샷
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label="시세 스냅샷 새로고침"
              className="h-8 shrink-0 border-terminal-border bg-terminal-bg px-2.5 text-xs text-terminal-secondary hover:text-terminal-primary"
            >
              <RotateCw
                className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
                aria-hidden="true"
              />
              <span>새로고침</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-terminal-secondary xl:hidden">
        <span>코인: 실시간 WS · 주식: 30초 스냅샷</span>
      </div>
    </div>
  );
}
