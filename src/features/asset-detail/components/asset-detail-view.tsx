"use client";

import { Activity, ArrowLeft, SearchX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { StaleBanner } from "@/components/common/stale-banner";
import { Button } from "@/components/ui/button";
import { ASSET_CLASS, CURRENCY } from "@/lib/market/schema";
import { cn } from "@/lib/utils";

import { useAssetSummary } from "../hooks/use-asset-summary";
import { useCandleChart } from "../hooks/use-candle-chart";
import {
  AssetSummaryHeader,
  AssetSummaryHeaderSkeleton,
} from "./asset-summary-header";
import { CandleChart } from "./candle-chart";
import { CryptoSidePanel } from "./crypto-side-panel";
import type { CryptoMobileTab } from "./crypto-side-panel";
import {
  StockSnapshotPanel,
  StockSnapshotPanelSkeleton,
} from "./stock-snapshot-panel";

export type AssetDetailViewProps = {
  symbol: string;
  sidePanel?: ReactNode;
};

type MobileDetailTab = "chart" | "orderbook" | "trades" | "snapshot";

const CRYPTO_MOBILE_TABS: readonly {
  value: CryptoMobileTab;
  label: string;
  panelId: string;
}[] = [
  { value: "chart", label: "차트", panelId: "asset-detail-chart-panel" },
  { value: "orderbook", label: "호가", panelId: "asset-detail-side-panel" },
  { value: "trades", label: "체결", panelId: "asset-detail-side-panel" },
];

const STOCK_MOBILE_TABS: readonly {
  value: "chart" | "snapshot";
  label: string;
  panelId: string;
}[] = [
  { value: "chart", label: "차트", panelId: "asset-detail-chart-panel" },
  { value: "snapshot", label: "종목 정보", panelId: "asset-detail-side-panel" },
];

export function AssetDetailView({ symbol, sidePanel }: AssetDetailViewProps) {
  const [mobileTab, setMobileTab] = useState<MobileDetailTab>("chart");

  const summaryQuery = useAssetSummary(symbol);
  const { parsedSymbol, normalizedSymbol, isInvalidSymbol, isNotFound } =
    summaryQuery;

  const candleChart = useCandleChart(
    normalizedSymbol,
    parsedSymbol?.assetClass ?? null,
    !isNotFound,
  );

  if (isInvalidSymbol || isNotFound || !parsedSymbol) {
    return (
      <section className="py-6">
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title="종목을 찾을 수 없습니다"
          description={`요청하신 심볼(${normalizedSymbol || symbol})이 올바르지 않거나 지원되지 않는 종목입니다. 통합 검색(⌘K 또는 /)을 통해 다른 종목을 선택해 주세요.`}
          action={
            <Button asChild variant="default">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>대시보드로 돌아가기</span>
              </Link>
            </Button>
          }
        />
      </section>
    );
  }

  if (summaryQuery.isError && !summaryQuery.data) {
    return (
      <section className="py-6">
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="종목 정보를 불러오지 못했습니다"
          description="일시적인 네트워크 또는 데이터 제공자 오류가 발생했습니다. 다시 시도해 주세요."
          action={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                onClick={() => void summaryQuery.refetch()}
              >
                다시 시도
              </Button>
              <Button asChild variant="outline">
                <Link href="/">대시보드로 돌아가기</Link>
              </Button>
            </div>
          }
        />
      </section>
    );
  }

  const summaryData = summaryQuery.data;
  const isCrypto = parsedSymbol.assetClass === ASSET_CLASS.CRYPTO;
  const currency =
    summaryData?.summary.quote.currency ??
    (parsedSymbol.assetClass === ASSET_CLASS.US_STOCK
      ? CURRENCY.USD
      : CURRENCY.KRW);

  const isStale = Boolean(summaryData?.isStale || candleChart.isStale);
  const staleUpdatedAt = summaryData?.updatedAt ?? candleChart.updatedAt;

  const mobileTabs = isCrypto ? CRYPTO_MOBILE_TABS : STOCK_MOBILE_TABS;
  const effectiveMobileTab: MobileDetailTab = isCrypto
    ? mobileTab === "snapshot"
      ? "chart"
      : mobileTab
    : mobileTab === "orderbook" || mobileTab === "trades"
      ? "chart"
      : mobileTab;

  const effectiveCryptoMobileTab: CryptoMobileTab =
    effectiveMobileTab === "orderbook" || effectiveMobileTab === "trades"
      ? effectiveMobileTab
      : "chart";

  const handleMobileTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % mobileTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + mobileTabs.length) % mobileTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = mobileTabs.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetTab = mobileTabs[nextIndex];
      if (!targetTab) {
        return;
      }
      setMobileTab(targetTab.value);
      const tabEl = document.getElementById(
        `asset-mobile-tab-${targetTab.value}`,
      );
      tabEl?.focus();
    }
  };

  const handleRetryAll = () => {
    void summaryQuery.refetch();
    void candleChart.refetch();
  };

  return (
    <section className="space-y-3">
      {isStale ? (
        <StaleBanner
          updatedAt={staleUpdatedAt}
          onRetry={handleRetryAll}
          isRetrying={summaryQuery.isFetching || candleChart.isFetching}
        />
      ) : null}

      <div className="overflow-hidden rounded-sm border border-terminal-border bg-terminal-panel">
        {summaryQuery.isLoading || !summaryData ? (
          <AssetSummaryHeaderSkeleton />
        ) : (
          <AssetSummaryHeader
            symbol={normalizedSymbol}
            summary={summaryData.summary}
            usdKrwRate={summaryData.usdKrwRate}
          />
        )}

        {/* Mobile View Switcher Tab Bar (hidden on lg+ where chart and side panel render side-by-side) */}
        <div
          role="tablist"
          aria-label="종목 상세 패널 전환"
          className="grid grid-flow-col auto-cols-fr border-b border-terminal-border bg-terminal-surface lg:hidden"
        >
          {mobileTabs.map((tab, index) => {
            const isSelected = effectiveMobileTab === tab.value;
            return (
              <button
                key={tab.value}
                id={`asset-mobile-tab-${tab.value}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={tab.panelId}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setMobileTab(tab.value)}
                onKeyDown={(event) => handleMobileTabKeyDown(event, index)}
                className={cn(
                  "relative cursor-pointer py-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                  isSelected
                    ? "text-terminal-primary after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-accent"
                    : "text-terminal-secondary hover:text-terminal-primary",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_352px] lg:divide-x lg:divide-terminal-border">
          <div
            id="asset-detail-chart-panel"
            className={cn(
              "min-w-0",
              effectiveMobileTab !== "chart" && "hidden lg:block",
            )}
          >
            <CandleChart
              symbol={normalizedSymbol}
              assetClass={parsedSymbol.assetClass}
              currency={currency}
              interval={candleChart.interval}
              availableIntervals={candleChart.availableIntervals}
              onIntervalChange={candleChart.setInterval}
              maVisibility={candleChart.maVisibility}
              onToggleMa={candleChart.toggleMa}
              candles={candleChart.candles}
              sma5={candleChart.sma5}
              sma20={candleChart.sma20}
              sma60={candleChart.sma60}
              isLoading={candleChart.isLoading}
              isError={candleChart.isError}
              isLoadingMore={candleChart.isLoadingMore}
              onLoadMore={() => {
                void candleChart.loadOlderCandles();
              }}
              onRetry={() => {
                void candleChart.refetch();
              }}
            />
          </div>

          <div
            id="asset-detail-side-panel"
            className={cn(
              "min-w-0",
              effectiveMobileTab === "chart" ? "hidden lg:block" : "block",
            )}
          >
            {sidePanel ??
              (isCrypto ? (
                <CryptoSidePanel
                  symbol={normalizedSymbol}
                  code={parsedSymbol.code}
                  currency={currency}
                  assetClass={parsedSymbol.assetClass}
                  mobileTab={effectiveCryptoMobileTab}
                />
              ) : summaryQuery.isLoading || !summaryData ? (
                <StockSnapshotPanelSkeleton />
              ) : (
                <StockSnapshotPanel summary={summaryData.summary} />
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
