"use client";

import {
  AlertCircle,
  ChevronDown,
  LayoutGrid,
  Maximize2,
} from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { KeyboardEvent } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CLASS } from "@/lib/market/schema";
import type { AssetClass, UnifiedQuote } from "@/lib/market/schema";
import { useColorSchemeStore } from "@/lib/preferences/color-scheme-store";
import { cn } from "@/lib/utils";

import {
  computeSquarifiedTreemap,
  getHeatmapColorLegendStops,
  resolveHeatmapWeight,
} from "../lib/treemap-layout";
import type {
  HeatmapWeightBasis,
  TreemapContainerSize,
} from "../lib/treemap-layout";
import { MarketHeatmapModal } from "./market-heatmap-modal";
import { MarketHeatmapTile } from "./market-heatmap-tile";

export type MarketHeatmapProps = {
  snapshotQuotes: readonly UnifiedQuote[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
};

type HeatmapAssetOption = {
  value: AssetClass;
  label: string;
};

type WeightedQuoteItem = {
  quote: UnifiedQuote;
  weight: number;
  basis: HeatmapWeightBasis;
};

const HEATMAP_ASSET_OPTIONS: readonly HeatmapAssetOption[] = [
  { value: ASSET_CLASS.CRYPTO, label: "코인" },
  { value: ASSET_CLASS.US_STOCK, label: "미국 주식" },
  { value: ASSET_CLASS.KR_STOCK, label: "국내 주식" },
] as const;

const HEATMAP_ASSET_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "코인",
  [ASSET_CLASS.US_STOCK]: "미국 주식",
  [ASSET_CLASS.KR_STOCK]: "국내 주식",
};

const MINI_MAX_ITEMS = 28;
const MODAL_MAX_ITEMS = 40;

const getWeightBasisCaption = (assetClass: AssetClass): string =>
  assetClass === ASSET_CLASS.CRYPTO
    ? "면적 기준: 24h 거래대금"
    : "면적 기준: 시가총액 (ETF 등 미제공 시 거래대금)";

const useContainerSize = (element: HTMLDivElement | null): TreemapContainerSize => {
  const [size, setSize] = useState<TreemapContainerSize>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    if (!element || typeof ResizeObserver === "undefined") {
      return undefined;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      const nextWidth = Math.round(entry.contentRect.width * 10) / 10;
      const nextHeight = Math.round(entry.contentRect.height * 10) / 10;

      setSize((prev) =>
        Math.abs(prev.width - nextWidth) < 0.5 &&
        Math.abs(prev.height - nextHeight) < 0.5
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return size;
};

type HeatmapAssetTabsProps = {
  value: AssetClass;
  onChange: (next: AssetClass) => void;
  idPrefix: string;
};

function HeatmapAssetTabs({
  value,
  onChange,
  idPrefix,
}: HeatmapAssetTabsProps) {
  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % HEATMAP_ASSET_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + HEATMAP_ASSET_OPTIONS.length) %
        HEATMAP_ASSET_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = HEATMAP_ASSET_OPTIONS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = HEATMAP_ASSET_OPTIONS[nextIndex];
      onChange(target.value);
      document.getElementById(`${idPrefix}-${target.value}`)?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label="히트맵 자산군 선택"
      className="inline-flex items-center rounded border border-terminal-border bg-terminal-bg p-0.5"
    >
      {HEATMAP_ASSET_OPTIONS.map((option, index) => {
        const isSelected = value === option.value;
        return (
          <button
            key={option.value}
            id={`${idPrefix}-${option.value}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "cursor-pointer rounded-[2px] px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
              isSelected
                ? "bg-terminal-elevated text-terminal-primary shadow-sm"
                : "text-terminal-secondary hover:text-terminal-primary",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function HeatmapColorLegend() {
  const colorScheme = useColorSchemeStore((state) => state.colorScheme);
  const stops = useMemo(
    () => getHeatmapColorLegendStops(colorScheme),
    [colorScheme],
  );

  return (
    <div
      aria-label="등락률 색상 범례 (-5%에서 +5% 이상)"
      className="flex items-center gap-1.5 font-mono text-[10px] text-terminal-secondary tabular-nums"
    >
      <span>-5%</span>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {stops.map((stop) => (
          <span
            key={stop.label}
            title={stop.label}
            style={{
              backgroundColor: stop.backgroundColor,
              borderColor: stop.borderColor,
            }}
            className="h-2.5 w-3.5 rounded-[1px] border"
          />
        ))}
      </div>
      <span>+5%</span>
    </div>
  );
}

function HeatmapSkeletonGrid() {
  return (
    <div
      aria-hidden="true"
      className="grid h-full w-full grid-cols-12 grid-rows-6 gap-1"
    >
      <Skeleton className="col-span-5 row-span-4 rounded-[2px]" />
      <Skeleton className="col-span-4 row-span-3 rounded-[2px]" />
      <Skeleton className="col-span-3 row-span-3 rounded-[2px]" />
      <Skeleton className="col-span-4 row-span-3 rounded-[2px]" />
      <Skeleton className="col-span-3 row-span-2 rounded-[2px]" />
      <Skeleton className="col-span-5 row-span-2 rounded-[2px]" />
      <Skeleton className="col-span-3 row-span-1 rounded-[2px]" />
    </div>
  );
}

type HeatmapCanvasProps = {
  weightedItems: readonly WeightedQuoteItem[];
  maxItems: number;
  isLoading: boolean;
  isError: boolean;
  assetClass: AssetClass;
  onRetry: () => void;
  onTileNavigate?: () => void;
  className?: string;
};

function HeatmapCanvas({
  weightedItems,
  maxItems,
  isLoading,
  isError,
  assetClass,
  onRetry,
  onTileNavigate,
  className,
}: HeatmapCanvasProps) {
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const size = useContainerSize(containerEl);

  const cappedItems = useMemo(
    () => weightedItems.slice(0, maxItems),
    [weightedItems, maxItems],
  );

  const itemBySymbol = useMemo(() => {
    const map = new Map<string, WeightedQuoteItem>();
    for (const item of cappedItems) {
      map.set(item.quote.symbol, item);
    }
    return map;
  }, [cappedItems]);

  const layoutRects = useMemo(() => {
    if (size.width <= 0 || size.height <= 0 || cappedItems.length === 0) {
      return [];
    }

    return computeSquarifiedTreemap(
      cappedItems.map((item) => ({
        id: item.quote.symbol,
        weight: item.weight,
      })),
      size,
    );
  }, [cappedItems, size]);

  if (isLoading && weightedItems.length === 0) {
    return (
      <div className={cn("relative h-full w-full overflow-hidden", className)}>
        <HeatmapSkeletonGrid />
      </div>
    );
  }

  if (isError && weightedItems.length === 0) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center", className)}>
        <EmptyState
          icon={<AlertCircle className="h-6 w-6 text-down" />}
          title="히트맵 데이터를 불러오지 못했습니다"
          description="네트워크 상태를 확인한 뒤 다시 시도해 주세요."
          action={
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              다시 시도
            </Button>
          }
          className="h-full w-full border-0 bg-transparent py-6"
        />
      </div>
    );
  }

  if (cappedItems.length === 0) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center", className)}>
        <EmptyState
          icon={<LayoutGrid className="h-6 w-6" />}
          title="표시할 히트맵 데이터가 없습니다"
          description={`${HEATMAP_ASSET_LABEL[assetClass]} 시가총액 또는 거래대금 스냅샷이 수신되면 자동으로 표시됩니다.`}
          className="h-full w-full border-0 bg-transparent py-6"
        />
      </div>
    );
  }

  return (
    <div
      ref={setContainerEl}
      role="region"
      aria-label={`${HEATMAP_ASSET_LABEL[assetClass]} 마켓 히트맵`}
      className={cn(
        "relative h-full w-full overflow-hidden rounded-[2px]",
        className,
      )}
    >
      {size.width <= 0 || size.height <= 0 ? (
        <HeatmapSkeletonGrid />
      ) : (
        layoutRects.map((rect) => {
          const entry = itemBySymbol.get(rect.id);
          if (!entry) {
            return null;
          }

          return (
            <MarketHeatmapTile
              key={rect.id}
              rect={rect}
              snapshotQuote={entry.quote}
              weightBasis={entry.basis}
              onNavigate={onTileNavigate}
            />
          );
        })
      )}
    </div>
  );
}

export function MarketHeatmap({
  snapshotQuotes,
  isLoading,
  isError,
  onRetry,
}: MarketHeatmapProps) {
  const panelId = useId();
  const inlineTabPrefix = useId();
  const modalTabPrefix = useId();

  const [isExpanded, setIsExpanded] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [assetClass, setAssetClass] = useState<AssetClass>(ASSET_CLASS.CRYPTO);

  const assetQuotes = useMemo(
    () => snapshotQuotes.filter((quote) => quote.assetClass === assetClass),
    [snapshotQuotes, assetClass],
  );

  const weightedItems = useMemo<WeightedQuoteItem[]>(() => {
    const items: WeightedQuoteItem[] = [];
    for (const quote of assetQuotes) {
      const { weight, basis } = resolveHeatmapWeight(quote);
      if (weight > 0) {
        items.push({ quote, weight, basis });
      }
    }

    items.sort((a, b) => {
      if (b.weight !== a.weight) {
        return b.weight - a.weight;
      }
      return a.quote.symbol.localeCompare(b.quote.symbol);
    });

    return items;
  }, [assetQuotes]);

  const breadthSummary = useMemo(() => {
    let rising = 0;
    let falling = 0;

    for (const quote of assetQuotes) {
      if (quote.changeRate > 0) {
        rising += 1;
      } else if (quote.changeRate < 0) {
        falling += 1;
      }
    }

    return {
      rising,
      falling,
      total: assetQuotes.length,
    };
  }, [assetQuotes]);

  const handleToggleExpanded = () => {
    setIsExpanded((prev) => !prev);
  };

  const handleOpenModal = () => {
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const basisCaption = getWeightBasisCaption(assetClass);
  const miniCount = Math.min(weightedItems.length, MINI_MAX_ITEMS);
  const modalCount = Math.min(weightedItems.length, MODAL_MAX_ITEMS);

  return (
    <div className="overflow-hidden rounded-sm border border-terminal-border bg-terminal-panel">
      <div
        className={cn(
          "flex flex-col gap-2 bg-terminal-surface px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4",
          isExpanded && "border-b border-terminal-border",
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:justify-start">
          <div className="flex items-center gap-1.5">
            <LayoutGrid
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-accent"
            />
            <h2 className="text-xs font-semibold tracking-tight text-terminal-primary">
              마켓 히트맵
            </h2>
          </div>

          {isLoading && breadthSummary.total === 0 ? (
            <Skeleton className="h-5 w-32 rounded-[3px]" />
          ) : (
            <div
              className="inline-flex items-center gap-1.5 rounded-[3px] border border-terminal-border-subtle bg-terminal-bg px-2 py-0.5 text-[11px]"
              aria-label={`${HEATMAP_ASSET_LABEL[assetClass]} 상승 ${breadthSummary.rising}개, 하락 ${breadthSummary.falling}개`}
            >
              <span className="font-medium text-terminal-secondary">
                {HEATMAP_ASSET_LABEL[assetClass]}
              </span>
              <span className="text-terminal-muted" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-up tabular-nums">
                상승 {breadthSummary.rising}
              </span>
              <span className="text-terminal-muted" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-down tabular-nums">
                하락 {breadthSummary.falling}
              </span>
            </div>
          )}
        </div>

        <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenModal}
            aria-label="마켓 히트맵 확대 보기"
            className="h-7 w-full justify-center border-terminal-border bg-terminal-bg px-2 text-[11px] text-terminal-secondary hover:bg-terminal-elevated hover:text-terminal-primary sm:w-auto"
          >
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
            <span>확대 보기</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleExpanded}
            aria-expanded={isExpanded}
            aria-controls={panelId}
            className="h-7 w-full justify-center border-terminal-border bg-terminal-bg px-2 text-[11px] text-terminal-secondary hover:bg-terminal-elevated hover:text-terminal-primary sm:w-auto"
          >
            <span>{isExpanded ? "접기" : "펼치기"}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "h-3 w-3 transition-transform duration-150",
                isExpanded && "rotate-180",
              )}
            />
          </Button>
        </div>
      </div>

      {isExpanded ? (
        <div id={panelId}>
          <div className="flex flex-col gap-2 border-b border-terminal-border-subtle bg-terminal-panel px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <HeatmapAssetTabs
                value={assetClass}
                onChange={setAssetClass}
                idPrefix={inlineTabPrefix}
              />
              <span className="text-[11px] text-terminal-secondary">
                {basisCaption}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              {miniCount > 0 ? (
                <span className="font-mono text-[10px] text-terminal-secondary tabular-nums">
                  상위 {miniCount}종목
                </span>
              ) : null}
              <HeatmapColorLegend />
            </div>
          </div>

          <div className="h-[260px] w-full bg-terminal-bg p-1 sm:h-[300px]">
            <HeatmapCanvas
              weightedItems={weightedItems}
              maxItems={MINI_MAX_ITEMS}
              isLoading={isLoading}
              isError={isError}
              assetClass={assetClass}
              onRetry={onRetry}
            />
          </div>
        </div>
      ) : null}

      <MarketHeatmapModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        toolbar={
          <HeatmapAssetTabs
            value={assetClass}
            onChange={setAssetClass}
            idPrefix={modalTabPrefix}
          />
        }
        statusBar={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-terminal-secondary">
              <span>{basisCaption}</span>
              <span className="text-terminal-muted" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-up tabular-nums">
                상승 {breadthSummary.rising}
              </span>
              <span className="text-terminal-muted" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-down tabular-nums">
                하락 {breadthSummary.falling}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {modalCount > 0 ? (
                <span className="font-mono text-[10px] text-terminal-secondary tabular-nums">
                  상위 {modalCount}종목
                </span>
              ) : null}
              <HeatmapColorLegend />
            </div>
          </div>
        }
      >
        <HeatmapCanvas
          weightedItems={weightedItems}
          maxItems={MODAL_MAX_ITEMS}
          isLoading={isLoading}
          isError={isError}
          assetClass={assetClass}
          onRetry={onRetry}
          onTileNavigate={handleCloseModal}
        />
      </MarketHeatmapModal>
    </div>
  );
}
