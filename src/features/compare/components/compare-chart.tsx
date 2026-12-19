"use client";

import {
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
} from "lightweight-charts";
import type {
  BusinessDay,
  IChartApi,
  ISeriesApi,
  LineData,
  LineWidth,
  MouseEventParams,
  Time,
} from "lightweight-charts";
import { RotateCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatChangeRate, formatPrice } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

import type { ComparePoint, CompareRange, CompareSeries } from "../schema";

export type CompareChartProps = {
  dates: readonly string[];
  series: readonly CompareSeries[];
  colorBySymbol: ReadonlyMap<string, string>;
  hiddenSymbols: ReadonlySet<string>;
  focusedSymbol: string | null;
  onToggleVisibility: (symbol: string) => void;
  range: CompareRange;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
};

const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{6})$/;

const hexToRgba = (hex: string, alpha: number): string => {
  const match = HEX_COLOR_PATTERN.exec(hex);
  if (!match) {
    return hex;
  }
  const value = match[1];
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const formatAxisPercent = (value: number): string => {
  if (!Number.isFinite(value)) {
    return "0.00%";
  }
  const rounded = Math.abs(value) < 0.005 ? 0 : value;
  const formatted = rounded.toFixed(2);
  return rounded > 0 ? `+${formatted}%` : `${formatted}%`;
};

const padTwo = (value: number): string => String(value).padStart(2, "0");

const isBusinessDay = (time: Time): time is BusinessDay =>
  typeof time === "object" &&
  time !== null &&
  "year" in time &&
  "month" in time &&
  "day" in time;

const extractDateKeyFromTime = (time: Time): string | null => {
  if (typeof time === "string") {
    return time;
  }
  if (isBusinessDay(time)) {
    return `${time.year}-${padTwo(time.month)}-${padTwo(time.day)}`;
  }
  return null;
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

export function CompareChart({
  dates,
  series,
  colorBySymbol,
  hiddenSymbols,
  focusedSymbol,
  onToggleVisibility,
  range,
  isLoading,
  isFetching,
  isError,
  errorMessage,
  onRetry,
}: CompareChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const baselineSeriesRef = useRef<ISeriesApi<"Line", Time> | null>(null);
  const lineSeriesMapRef = useRef<Map<string, ISeriesApi<"Line", Time>>>(
    new Map(),
  );
  const lastFittedKeyRef = useRef<string | null>(null);

  const fitKey = useMemo(
    () =>
      `${range}:${series.map((item) => item.symbol).join(",")}:${dates.length}`,
    [range, series, dates.length],
  );
  const activeFitKeyRef = useRef(fitKey);

  const [hoveredState, setHoveredState] = useState<{
    fitKey: string;
    date: string;
  } | null>(null);

  useEffect(() => {
    activeFitKeyRef.current = fitKey;
  }, [fitKey]);

  const pointsBySymbolAndDate = useMemo(() => {
    const outer = new Map<string, Map<string, ComparePoint>>();
    for (const item of series) {
      const inner = new Map<string, ComparePoint>();
      for (const point of item.points) {
        inner.set(point.date, point);
      }
      outer.set(item.symbol, inner);
    }
    return outer;
  }, [series]);

  // Create chart instance and 0% baseline reference line once on mount.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    const lineSeriesMap = lineSeriesMapRef.current;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#111216" },
        textColor: "#9096A4",
        fontFamily:
          'var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, monospace',
        fontSize: 11,
      },
      localization: {
        priceFormatter: formatAxisPercent,
      },
      grid: {
        vertLines: { color: "rgba(34, 37, 44, 0.45)" },
        horzLines: { color: "rgba(34, 37, 44, 0.45)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(144, 150, 164, 0.4)",
          labelBackgroundColor: "#181A20",
        },
        horzLine: {
          color: "rgba(144, 150, 164, 0.4)",
          labelBackgroundColor: "#181A20",
        },
      },
      rightPriceScale: {
        borderColor: "#22252C",
        scaleMargins: {
          top: 0.1,
          bottom: 0.1,
        },
      },
      timeScale: {
        borderColor: "#22252C",
        timeVisible: false,
        secondsVisible: false,
      },
    });

    const baselineSeries = chart.addSeries(LineSeries, {
      color: "rgba(144, 150, 164, 0.5)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      priceFormat: {
        type: "custom",
        minMove: 0.01,
        formatter: formatAxisPercent,
      },
    });

    chartRef.current = chart;
    baselineSeriesRef.current = baselineSeries;

    const handleCrosshairMove = (param: MouseEventParams<Time>) => {
      if (!param.point || param.time === undefined) {
        setHoveredState(null);
        return;
      }
      const dateKey = extractDateKeyFromTime(param.time);
      setHoveredState(
        dateKey ? { fitKey: activeFitKeyRef.current, date: dateKey } : null,
      );
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({
          width: Math.floor(width),
          height: Math.floor(height),
        });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.remove();
      chartRef.current = null;
      baselineSeriesRef.current = null;
      lineSeriesMap.clear();
    };
  }, []);

  // Sync baseline and normalized asset line series data.
  useEffect(() => {
    const chart = chartRef.current;
    const baselineSeries = baselineSeriesRef.current;
    if (!chart || !baselineSeries) {
      return;
    }

    const baselineData: LineData<Time>[] = dates.map((date) => ({
      time: date,
      value: 0,
    }));
    baselineSeries.setData(baselineData);

    const lineMap = lineSeriesMapRef.current;
    const incomingSymbols = new Set(series.map((item) => item.symbol));

    for (const [symbol, existingSeries] of lineMap.entries()) {
      if (!incomingSymbols.has(symbol)) {
        chart.removeSeries(existingSeries);
        lineMap.delete(symbol);
      }
    }

    for (const item of series) {
      let lineApi = lineMap.get(item.symbol);
      const baseColor = colorBySymbol.get(item.symbol) ?? "#E5A93C";

      if (!lineApi) {
        lineApi = chart.addSeries(LineSeries, {
          color: baseColor,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          crosshairMarkerVisible: true,
          crosshairMarkerRadius: 3.5,
          title: item.code,
          priceFormat: {
            type: "custom",
            minMove: 0.01,
            formatter: formatAxisPercent,
          },
        });
        lineMap.set(item.symbol, lineApi);
      }

      const lineData: LineData<Time>[] = item.points.map((point) => ({
        time: point.date,
        value: point.returnPercent,
      }));
      lineApi.setData(lineData);
    }

    if (dates.length > 0 && lastFittedKeyRef.current !== fitKey) {
      chart.timeScale().fitContent();
      lastFittedKeyRef.current = fitKey;
    }
  }, [dates, series, colorBySymbol, fitKey]);

  // Apply visibility, color, and focus highlight styles without resetting data.
  useEffect(() => {
    const lineMap = lineSeriesMapRef.current;
    const activeFocusedSymbol =
      focusedSymbol !== null && !hiddenSymbols.has(focusedSymbol)
        ? focusedSymbol
        : null;

    for (const item of series) {
      const lineApi = lineMap.get(item.symbol);
      if (!lineApi) {
        continue;
      }
      const baseColor = colorBySymbol.get(item.symbol) ?? "#E5A93C";
      const isVisible = !hiddenSymbols.has(item.symbol);
      const isDimmed =
        activeFocusedSymbol !== null && activeFocusedSymbol !== item.symbol;
      const lineWidth: LineWidth =
        activeFocusedSymbol === item.symbol ? 3 : 2;

      lineApi.applyOptions({
        visible: isVisible,
        color: isDimmed ? hexToRgba(baseColor, 0.25) : baseColor,
        lineWidth,
        lastValueVisible: isVisible && !isDimmed,
        crosshairMarkerVisible: isVisible,
      });
    }
  }, [series, colorBySymbol, hiddenSymbols, focusedSymbol]);

  const hoveredDate =
    hoveredState?.fitKey === fitKey ? hoveredState.date : null;
  const activeDate = hoveredDate ?? dates[dates.length - 1] ?? null;
  const isHovering = hoveredDate !== null;

  return (
    <div className="flex flex-col bg-terminal-panel">
      <div
        aria-live="off"
        className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-terminal-border-subtle bg-terminal-panel px-4 py-2 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
            <span className="font-medium text-terminal-primary">
              {activeDate ?? "-"}
            </span>
            <span className="text-[10px] text-terminal-secondary">
              {isHovering ? "선택 시점" : "최신 기준"}
            </span>
          </div>

          <span aria-hidden="true" className="hidden h-3 w-px bg-terminal-border sm:inline-block" />

          {series.map((item) => {
            const color = colorBySymbol.get(item.symbol) ?? "#E5A93C";
            const isHidden = hiddenSymbols.has(item.symbol);
            const point = activeDate
              ? pointsBySymbolAndDate.get(item.symbol)?.get(activeDate)
              : undefined;

            return (
              <button
                key={item.symbol}
                type="button"
                onClick={() => onToggleVisibility(item.symbol)}
                aria-pressed={!isHidden}
                className={cn(
                  "inline-flex cursor-pointer flex-wrap items-center gap-1.5 rounded-[3px] px-1.5 py-0.5 text-[11px] transition-all duration-100 hover:bg-terminal-elevated/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                  isHidden && "opacity-40 line-through",
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="font-medium text-terminal-primary">
                  {item.code}
                </span>
                {point ? (
                  <>
                    <span
                      className={cn(
                        "font-mono font-semibold tabular-nums",
                        getRateToneClass(point.returnPercent),
                      )}
                    >
                      {formatChangeRate(point.returnPercent)}
                    </span>
                    <span className="font-mono text-[10px] text-terminal-secondary tabular-nums">
                      {formatPrice(point.price, item.currency, item.assetClass, {
                        shouldShowSymbol: true,
                      })}
                    </span>
                    {point.isCarryForward ? (
                      <span className="rounded-[2px] border border-terminal-border bg-terminal-surface px-1 py-0.5 text-[9px] leading-none text-terminal-secondary">
                        휴장·직전 종가
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="font-mono text-[10px] text-terminal-secondary">
                    데이터 없음
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isFetching && series.length > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-terminal-secondary">
            <RotateCw className="h-3 w-3 animate-spin" aria-hidden="true" />
            <span>갱신 중...</span>
          </span>
        ) : null}
      </div>

      <div className="relative h-[380px] w-full overflow-hidden bg-terminal-panel sm:h-[448px]">
        <div
          ref={containerRef}
          aria-label="이종 자산 정규화 누적 수익률 비교 차트"
          className="absolute inset-0"
        />

        {isLoading && series.length === 0 ? (
          <div className="absolute inset-0 z-20 flex flex-col justify-between bg-terminal-panel p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="relative flex flex-1 items-end gap-3 py-6">
              <Skeleton className="h-1/2 flex-1 opacity-40" />
              <Skeleton className="h-2/3 flex-1 opacity-55" />
              <Skeleton className="h-3/5 flex-1 opacity-45" />
              <Skeleton className="h-4/5 flex-1 opacity-60" />
              <Skeleton className="h-3/4 flex-1 opacity-50" />
            </div>
            <div className="flex justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        ) : null}

        {isError && series.length === 0 ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-terminal-panel px-6 text-center">
            <p className="text-sm font-medium text-terminal-primary">
              비교 차트 데이터를 불러오지 못했습니다.
            </p>
            <p className="max-w-md text-xs text-terminal-secondary">
              {errorMessage ??
                "외부 시세 API 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="mt-1 h-8 rounded"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>다시 시도</span>
            </Button>
          </div>
        ) : null}

        {!isLoading && !isError && series.length === 0 ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-terminal-panel px-6 text-center">
            <p className="text-sm font-medium text-terminal-primary">
              표시할 비교 시계열이 없습니다.
            </p>
            <p className="mt-1 text-xs text-terminal-secondary">
              상단에서 종목을 추가하거나 프리셋을 선택해 주세요.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
