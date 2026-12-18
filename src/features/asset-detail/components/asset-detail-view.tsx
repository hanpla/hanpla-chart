"use client";

import { Activity, ArrowLeft, SearchX } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { StaleBanner } from "@/components/common/stale-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CLASS, CURRENCY } from "@/lib/market/schema";
import type { AssetClass } from "@/lib/market/schema";

import { useAssetSummary } from "../hooks/use-asset-summary";
import { useCandleChart } from "../hooks/use-candle-chart";
import {
  AssetSummaryHeader,
  AssetSummaryHeaderSkeleton,
} from "./asset-summary-header";
import { CandleChart } from "./candle-chart";

export type AssetDetailViewProps = {
  symbol: string;
  sidePanel?: ReactNode;
};

type DefaultSidePanelProps = {
  assetClass: AssetClass;
};

function DefaultSidePanelPlaceholder({ assetClass }: DefaultSidePanelProps) {
  const isCrypto = assetClass === ASSET_CLASS.CRYPTO;

  return (
    <aside
      aria-label={isCrypto ? "실시간 호가 및 체결 패널" : "종목 스냅샷 패널"}
      className="flex min-h-[320px] flex-col justify-between rounded-xl border border-terminal-border bg-terminal-panel p-5 lg:min-h-[513px]"
    >
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold text-terminal-primary">
          <Activity
            className="h-4 w-4 text-terminal-secondary"
            aria-hidden="true"
          />
          <span>
            {isCrypto ? "실시간 호가창 · 체결 내역" : "시장 스냅샷 · 기간별 수익률"}
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-terminal-secondary">
          {isCrypto
            ? "업비트 WebSocket 기반 매수/매도 호가 Depth Bar 및 실시간 체결 스트림이 이 영역에 연결됩니다."
            : "장 상태, 시가총액, 52주 가격 범위, 기간별 수익률 요약 카드가 이 영역에 표시됩니다."}
        </p>
      </div>

      <div className="my-6 space-y-2.5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-terminal-border/80 bg-terminal-bg/60 px-3 py-2 text-[11px] text-terminal-secondary">
        Unit 5에서 실시간 보조 패널이 연동됩니다.
      </div>
    </aside>
  );
}

export function AssetDetailView({ symbol, sidePanel }: AssetDetailViewProps) {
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
      <section className="py-10">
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
      <section className="py-10">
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
  const currency =
    summaryData?.summary.quote.currency ??
    (parsedSymbol.assetClass === ASSET_CLASS.US_STOCK
      ? CURRENCY.USD
      : CURRENCY.KRW);

  const isStale = Boolean(summaryData?.isStale || candleChart.isStale);
  const staleUpdatedAt = summaryData?.updatedAt ?? candleChart.updatedAt;

  const handleRetryAll = () => {
    void summaryQuery.refetch();
    void candleChart.refetch();
  };

  return (
    <section className="space-y-4">
      {isStale ? (
        <StaleBanner
          updatedAt={staleUpdatedAt}
          onRetry={handleRetryAll}
          isRetrying={summaryQuery.isFetching || candleChart.isFetching}
        />
      ) : null}

      {summaryQuery.isLoading || !summaryData ? (
        <AssetSummaryHeaderSkeleton />
      ) : (
        <AssetSummaryHeader
          symbol={normalizedSymbol}
          summary={summaryData.summary}
          usdKrwRate={summaryData.usdKrwRate}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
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

        <div className="min-w-0">
          {sidePanel ?? (
            <DefaultSidePanelPlaceholder assetClass={parsedSymbol.assetClass} />
          )}
        </div>
      </div>
    </section>
  );
}
