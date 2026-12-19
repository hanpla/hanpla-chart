"use client";

import { useId } from "react";

import { StaleBanner } from "@/components/common/stale-banner";

import { useMarketFilters } from "../hooks/use-market-filters";
import { useMarketQuotes } from "../hooks/use-market-quotes";
import { MarketHeatmap } from "./market-heatmap";
import { MarketTable } from "./market-table";
import { MarketToolbar } from "./market-toolbar";

export function MarketDashboard() {
  const panelId = useId();
  const {
    snapshotQuotes,
    hasStaleData,
    updatedAt,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useMarketQuotes();

  const {
    activeTab,
    searchQuery,
    sortKey,
    sortDirection,
    tabCounts,
    filteredSymbols,
    setActiveTab,
    setSearchQuery,
    handleSortToggle,
    handleClearSearch,
  } = useMarketFilters(snapshotQuotes);

  const handleRefresh = () => {
    void refetch();
  };

  const shouldShowStaleBanner =
    snapshotQuotes.length > 0 && (hasStaleData || isError);

  return (
    <section aria-label="통합 실시간 마켓 대시보드" className="space-y-3">
      <h1 className="sr-only">실시간 통합 시세</h1>

      {shouldShowStaleBanner ? (
        <StaleBanner
          message={
            isError
              ? "최신 시세 갱신에 실패하여 직전 스냅샷 데이터를 표시하고 있습니다."
              : undefined
          }
          updatedAt={updatedAt}
          onRetry={handleRefresh}
          isRetrying={isFetching}
        />
      ) : null}

      <MarketHeatmap
        snapshotQuotes={snapshotQuotes}
        isLoading={isLoading}
        isError={isError}
        onRetry={handleRefresh}
      />

      <div className="overflow-hidden rounded-sm border border-terminal-border bg-terminal-panel">
        <MarketToolbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          tabCounts={tabCounts}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onRefresh={handleRefresh}
          isRefreshing={isFetching}
          panelId={panelId}
        />

        <MarketTable
          panelId={panelId}
          activeTab={activeTab}
          symbols={filteredSymbols}
          searchQuery={searchQuery}
          sortKey={sortKey}
          sortDirection={sortDirection}
          isLoading={isLoading}
          isError={isError}
          totalSnapshotCount={snapshotQuotes.length}
          onSortToggle={handleSortToggle}
          onClearSearch={handleClearSearch}
          onRetry={handleRefresh}
        />
      </div>
    </section>
  );
}
