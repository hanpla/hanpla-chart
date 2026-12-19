"use client";

import { AlertCircle, Info, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { StaleBanner } from "@/components/common/stale-banner";
import { Button } from "@/components/ui/button";

import { MAX_COMPARE_SYMBOLS, resolveCompareColor } from "../constants";
import { useCompareData } from "../hooks/use-compare-data";
import { useCompareUrlState } from "../hooks/use-compare-url-state";
import type { CompareRange, CompareSeries } from "../schema";
import { AssetPicker } from "./asset-picker";
import { CompareChart } from "./compare-chart";
import { CompareSummaryTable } from "./compare-summary-table";
import { CompareToolbar } from "./compare-toolbar";

export type CompareViewProps = {
  initialSymbols: readonly string[];
  initialRange: CompareRange;
};

const SINGLE_SYMBOL_SUGGESTIONS = [
  { symbol: "CRYPTO-BTC", label: "BTC 비트코인" },
  { symbol: "US-NVDA", label: "NVDA 엔비디아" },
  { symbol: "US-QQQ", label: "QQQ ETF" },
  { symbol: "KR-005930", label: "삼성전자" },
] as const;

export function CompareView({
  initialSymbols,
  initialRange,
}: CompareViewProps) {
  const {
    symbols,
    range,
    canAddMore,
    addSymbol,
    removeSymbol,
    applyPreset,
    setRange,
  } = useCompareUrlState({ initialSymbols, initialRange });

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useCompareData(symbols, range);

  const [hiddenSymbols, setHiddenSymbols] = useState<Set<string>>(
    () => new Set(),
  );
  const [focusedSymbol, setFocusedSymbol] = useState<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const colorBySymbol = useMemo(() => {
    const map = new Map<string, string>();
    symbols.forEach((symbol, index) => {
      map.set(symbol, resolveCompareColor(index));
    });
    return map;
  }, [symbols]);

  const series = useMemo<CompareSeries[]>(
    () => data?.series ?? [],
    [data?.series],
  );
  const dates = useMemo<string[]>(() => data?.dates ?? [], [data?.dates]);

  const seriesBySymbol = useMemo(() => {
    const map = new Map<string, CompareSeries>();
    for (const item of series) {
      map.set(item.symbol, item);
    }
    return map;
  }, [series]);

  const handleToggleVisibility = useCallback((symbol: string) => {
    setHiddenSymbols((prev) => {
      const next = new Set(prev);
      if (next.has(symbol)) {
        next.delete(symbol);
      } else {
        next.add(symbol);
      }
      return next;
    });
  }, []);

  const handleRemoveSymbol = useCallback(
    (symbol: string) => {
      setHiddenSymbols((prev) => {
        if (!prev.has(symbol)) {
          return prev;
        }
        const next = new Set(prev);
        next.delete(symbol);
        return next;
      });
      setFocusedSymbol((prev) => (prev === symbol ? null : prev));
      removeSymbol(symbol);
    },
    [removeSymbol],
  );

  const handleApplyPreset = useCallback(
    (presetSymbols: readonly string[]) => {
      setHiddenSymbols(new Set());
      setFocusedSymbol(null);
      applyPreset(presetSymbols);
    },
    [applyPreset],
  );

  const handleRetry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const failedSymbols = data?.failedSymbols ?? [];
  const quickSuggestions = useMemo(
    () =>
      SINGLE_SYMBOL_SUGGESTIONS.filter(
        (suggestion) => !symbols.includes(suggestion.symbol),
      ),
    [symbols],
  );

  return (
    <div className="space-y-3">
      {data?.isStale ? (
        <StaleBanner
          updatedAt={data.updatedAt}
          onRetry={handleRetry}
          isRetrying={isFetching}
        />
      ) : null}

      {symbols.length === 1 ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-sm border border-terminal-border border-l-2 border-l-accent bg-terminal-surface px-3.5 py-2.5 text-xs"
        >
          <div className="flex min-w-0 items-center gap-2 text-terminal-primary">
            <Info
              className="h-3.5 w-3.5 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>
              비교할 종목을 1~{MAX_COMPARE_SYMBOLS - 1}개 더 추가하면 동일 기준일(0.00%) 수익률 곡선을 한눈에 비교할 수 있습니다.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {quickSuggestions.map((item) => (
              <Button
                key={item.symbol}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addSymbol(item.symbol)}
                className="h-7 rounded-[3px] border-terminal-border bg-terminal-panel px-2 text-[11px] hover:border-accent-border hover:text-accent"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>{item.label}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {failedSymbols.length > 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-2 rounded-sm border border-accent-border/80 bg-accent-subtle/60 px-3.5 py-2 text-xs text-terminal-primary"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-medium">
              일부 종목 데이터를 불러오지 못했습니다.
            </p>
            <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-terminal-secondary">
              {failedSymbols.map((failed) => (
                <li key={failed.symbol} className="font-mono">
                  <span className="font-semibold text-terminal-primary">
                    {failed.symbol}
                  </span>
                  : {failed.reason}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-sm border border-terminal-border bg-terminal-panel">
        <CompareToolbar
          selectedSymbols={symbols}
          seriesBySymbol={seriesBySymbol}
          colorBySymbol={colorBySymbol}
          hiddenSymbols={hiddenSymbols}
          range={range}
          canAddMore={canAddMore}
          onRangeChange={setRange}
          onApplyPreset={handleApplyPreset}
          onToggleVisibility={handleToggleVisibility}
          onRemoveSymbol={handleRemoveSymbol}
          onOpenPicker={() => setIsPickerOpen(true)}
        />

        <CompareChart
          dates={dates}
          series={series}
          colorBySymbol={colorBySymbol}
          hiddenSymbols={hiddenSymbols}
          focusedSymbol={focusedSymbol}
          onToggleVisibility={handleToggleVisibility}
          range={range}
          isLoading={isLoading}
          isFetching={isFetching}
          isError={isError}
          errorMessage={error instanceof Error ? error.message : undefined}
          onRetry={handleRetry}
        />

        <CompareSummaryTable
          series={series}
          colorBySymbol={colorBySymbol}
          hiddenSymbols={hiddenSymbols}
          focusedSymbol={focusedSymbol}
          onFocusSymbol={setFocusedSymbol}
          isLoading={isLoading}
        />
      </div>

      <AssetPicker
        open={isPickerOpen}
        onOpenChange={setIsPickerOpen}
        selectedSymbols={symbols}
        onSelectSymbol={addSymbol}
      />
    </div>
  );
}
