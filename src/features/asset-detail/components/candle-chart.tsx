"use client";

import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
} from "lightweight-charts";
import type {
  CandlestickData,
  HistogramData,
  IChartApi,
  ISeriesApi,
  LineData,
  LogicalRange,
  MouseEventParams,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import { RotateCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { ASSET_CLASS, CURRENCY } from "@/lib/market/schema";
import type {
  AssetClass,
  CandleInterval,
  CandlePoint,
  Currency,
} from "@/lib/market/schema";
import { formatPrice, formatVolume } from "@/lib/math/format-price";
import { useColorSchemeStore } from "@/lib/preferences/color-scheme-store";
import { COLOR_SCHEME } from "@/lib/preferences/schema";
import type { ColorScheme } from "@/lib/preferences/schema";
import { cn } from "@/lib/utils";

import { CANDLE_INTERVAL_LABEL, MA_SERIES_CONFIG } from "../constants";
import type { MaKey, MaVisibility } from "../constants";
import {
  calculateSmaSeries,
  getCandleBucketTime,
} from "../lib/moving-average";
import type { SmaPoint } from "../lib/moving-average";

export type CandleChartProps = {
  symbol: string;
  assetClass: AssetClass;
  currency: Currency;
  interval: CandleInterval;
  availableIntervals: readonly CandleInterval[];
  onIntervalChange: (interval: CandleInterval) => void;
  maVisibility: MaVisibility;
  onToggleMa: (key: MaKey) => void;
  candles: readonly CandlePoint[];
  sma5: readonly SmaPoint[];
  sma20: readonly SmaPoint[];
  sma60: readonly SmaPoint[];
  isLoading: boolean;
  isError: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
};

type SchemePalette = {
  up: string;
  down: string;
  volUp: string;
  volDown: string;
};

const KR_PALETTE: SchemePalette = {
  up: "#F24E5A",
  down: "#3B8DF6",
  volUp: "rgba(242, 78, 90, 0.32)",
  volDown: "rgba(59, 141, 246, 0.32)",
};

const GLOBAL_PALETTE: SchemePalette = {
  up: "#10C982",
  down: "#F24E5A",
  volUp: "rgba(16, 201, 130, 0.32)",
  volDown: "rgba(242, 78, 90, 0.32)",
};

const getSchemePalette = (scheme: ColorScheme): SchemePalette =>
  scheme === COLOR_SCHEME.KR ? KR_PALETTE : GLOBAL_PALETTE;

const toUtcTimestamp = (seconds: number): UTCTimestamp =>
  seconds as UTCTimestamp;

const resolvePriceFormat = (
  referencePrice: number,
  currency: Currency,
  assetClass: AssetClass,
): { type: "price"; precision: number; minMove: number } => {
  if (currency === CURRENCY.KRW && assetClass === ASSET_CLASS.KR_STOCK) {
    return { type: "price", precision: 0, minMove: 1 };
  }

  if (currency === CURRENCY.KRW) {
    if (referencePrice >= 1000) {
      return { type: "price", precision: 0, minMove: 1 };
    }
    if (referencePrice >= 100) {
      return { type: "price", precision: 1, minMove: 0.1 };
    }
    if (referencePrice >= 1) {
      return { type: "price", precision: 2, minMove: 0.01 };
    }
    return { type: "price", precision: 6, minMove: 0.000001 };
  }

  if (referencePrice >= 1) {
    return { type: "price", precision: 2, minMove: 0.01 };
  }
  return { type: "price", precision: 4, minMove: 0.0001 };
};

const mapSmaToLineData = (points: readonly SmaPoint[]): LineData<Time>[] =>
  points.map((point) => ({
    time: toUtcTimestamp(point.time),
    value: point.value,
  }));

export function CandleChart({
  symbol,
  assetClass,
  currency,
  interval,
  availableIntervals,
  onIntervalChange,
  maVisibility,
  onToggleMa,
  candles,
  sma5,
  sma20,
  sma60,
  isLoading,
  isError,
  isLoadingMore,
  onLoadMore,
  onRetry,
}: CandleChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram", Time> | null>(null);
  const maSeriesRefs = useRef<{
    ma5: ISeriesApi<"Line", Time> | null;
    ma20: ISeriesApi<"Line", Time> | null;
    ma60: ISeriesApi<"Line", Time> | null;
  }>({
    ma5: null,
    ma20: null,
    ma60: null,
  });

  const candleByTimeRef = useRef<Map<number, CandlePoint>>(new Map());
  const liveCandlesRef = useRef<CandlePoint[]>([]);
  const lastBarRef = useRef<CandlePoint | null>(null);
  const lastFittedKeyRef = useRef<string | null>(null);
  const isApplyingDataRef = useRef(false);
  const activeSeriesKeyRef = useRef(`${symbol}:${interval}`);
  const onLoadMoreRef = useRef(onLoadMore);
  const colorSchemeRef = useRef<ColorScheme>(COLOR_SCHEME.KR);

  const [hoveredState, setHoveredState] = useState<{
    seriesKey: string;
    candle: CandlePoint;
  } | null>(null);

  const seriesKey = `${symbol}:${interval}`;
  const colorScheme = useColorSchemeStore((state) => state.colorScheme);
  const liveCryptoQuote = useRealtimeQuoteStore((state) =>
    assetClass === ASSET_CLASS.CRYPTO ? state.quotes[symbol] : undefined,
  );

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    activeSeriesKeyRef.current = seriesKey;
  }, [seriesKey]);

  // Create chart instance once on mount and clean up on unmount.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    const palette = getSchemePalette(colorSchemeRef.current);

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
      },
      timeScale: {
        borderColor: "#22252C",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: palette.up,
      downColor: palette.down,
      borderVisible: false,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });

    chart.priceScale("right").applyOptions({
      scaleMargins: {
        top: 0.08,
        bottom: 0.24,
      },
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    const ma5Series = chart.addSeries(LineSeries, {
      color: MA_SERIES_CONFIG[0].color,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const ma20Series = chart.addSeries(LineSeries, {
      color: MA_SERIES_CONFIG[1].color,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const ma60Series = chart.addSeries(LineSeries, {
      color: MA_SERIES_CONFIG[2].color,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    maSeriesRefs.current = {
      ma5: ma5Series,
      ma20: ma20Series,
      ma60: ma60Series,
    };

    const handleCrosshairMove = (param: MouseEventParams<Time>) => {
      if (!param.point || param.time === undefined) {
        setHoveredState(null);
        return;
      }

      if (typeof param.time === "number") {
        const matched = candleByTimeRef.current.get(param.time);
        setHoveredState(
          matched
            ? { seriesKey: activeSeriesKeyRef.current, candle: matched }
            : null,
        );
        return;
      }

      setHoveredState(null);
    };

    const handleLogicalRangeChange = (range: LogicalRange | null) => {
      if (isApplyingDataRef.current) {
        return;
      }
      if (range !== null && range.from < 10) {
        onLoadMoreRef.current();
      }
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);
    chart.timeScale().subscribeVisibleLogicalRangeChange(handleLogicalRangeChange);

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
      chart
        .timeScale()
        .unsubscribeVisibleLogicalRangeChange(handleLogicalRangeChange);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      maSeriesRefs.current = { ma5: null, ma20: null, ma60: null };
    };
  }, []);

  // Sync candle, volume, and MA series data when fetched or backfilled bars change.
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const { ma5, ma20, ma60 } = maSeriesRefs.current;

    if (!chart || !candleSeries || !volumeSeries || !ma5 || !ma20 || !ma60) {
      return;
    }

    const palette = getSchemePalette(colorSchemeRef.current);

    const isIntraday =
      interval === "1m" ||
      interval === "5m" ||
      interval === "15m" ||
      interval === "1h" ||
      interval === "4h";

    const lookupMap = new Map<number, CandlePoint>();
    const candlestickData: CandlestickData<Time>[] = [];
    const histogramData: HistogramData<Time>[] = [];

    for (const bar of candles) {
      lookupMap.set(bar.time, bar);
      const utcTime = toUtcTimestamp(bar.time);
      candlestickData.push({
        time: utcTime,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      });
      histogramData.push({
        time: utcTime,
        value: bar.volume,
        color: bar.close >= bar.open ? palette.volUp : palette.volDown,
      });
    }

    candleByTimeRef.current = lookupMap;
    liveCandlesRef.current = [...candles];
    lastBarRef.current = candles[candles.length - 1] ?? null;

    isApplyingDataRef.current = true;
    try {
      chart.timeScale().applyOptions({
        timeVisible: isIntraday,
        secondsVisible: false,
      });

      if (candles.length > 0) {
        const latestClose = candles[candles.length - 1]?.close ?? 1;
        candleSeries.applyOptions({
          priceFormat: resolvePriceFormat(latestClose, currency, assetClass),
        });
      }

      candleSeries.setData(candlestickData);
      volumeSeries.setData(histogramData);
      ma5.setData(mapSmaToLineData(sma5));
      ma20.setData(mapSmaToLineData(sma20));
      ma60.setData(mapSmaToLineData(sma60));

      if (candles.length > 0 && lastFittedKeyRef.current !== seriesKey) {
        if (candles.length > 100) {
          chart.timeScale().setVisibleLogicalRange({
            from: candles.length - 100,
            to: candles.length + 2,
          });
        } else {
          chart.timeScale().fitContent();
        }
        lastFittedKeyRef.current = seriesKey;
      }
    } finally {
      isApplyingDataRef.current = false;
    }
  }, [
    seriesKey,
    assetClass,
    currency,
    interval,
    candles,
    sma5,
    sma20,
    sma60,
  ]);

  // Update candle and volume colors immediately on color scheme change without resetting live WS data.
  useEffect(() => {
    colorSchemeRef.current = colorScheme;

    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries) {
      return;
    }

    const palette = getSchemePalette(colorScheme);
    candleSeries.applyOptions({
      upColor: palette.up,
      downColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    });

    const recoloredVolume: HistogramData<Time>[] = liveCandlesRef.current.map(
      (bar) => ({
        time: toUtcTimestamp(bar.time),
        value: bar.volume,
        color: bar.close >= bar.open ? palette.volUp : palette.volDown,
      }),
    );

    isApplyingDataRef.current = true;
    try {
      volumeSeries.setData(recoloredVolume);
    } finally {
      isApplyingDataRef.current = false;
    }
  }, [colorScheme]);

  // Toggle MA line visibility without re-creating series.
  useEffect(() => {
    maSeriesRefs.current.ma5?.applyOptions({ visible: maVisibility.ma5 });
    maSeriesRefs.current.ma20?.applyOptions({ visible: maVisibility.ma20 });
    maSeriesRefs.current.ma60?.applyOptions({ visible: maVisibility.ma60 });
  }, [maVisibility]);

  // Apply live WebSocket price ticks to the active crypto candle in real time.
  useEffect(() => {
    if (assetClass !== ASSET_CLASS.CRYPTO || !liveCryptoQuote) {
      return;
    }

    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const lastBar = lastBarRef.current;
    if (!candleSeries || !volumeSeries || !lastBar) {
      return;
    }

    const livePrice = liveCryptoQuote.price;
    if (
      !Number.isFinite(livePrice) ||
      livePrice <= 0 ||
      !Number.isFinite(liveCryptoQuote.updatedAt)
    ) {
      return;
    }

    const bucketTime = getCandleBucketTime(liveCryptoQuote.updatedAt, interval);
    if (bucketTime < lastBar.time) {
      return;
    }

    const nextBar: CandlePoint =
      bucketTime === lastBar.time
        ? {
            ...lastBar,
            high: Math.max(lastBar.high, livePrice),
            low: Math.min(lastBar.low, livePrice),
            close: livePrice,
          }
        : {
            time: bucketTime,
            open: lastBar.close,
            high: Math.max(lastBar.close, livePrice),
            low: Math.min(lastBar.close, livePrice),
            close: livePrice,
            volume: 0,
          };

    lastBarRef.current = nextBar;
    candleByTimeRef.current.set(nextBar.time, nextBar);

    const liveList = liveCandlesRef.current;
    if (liveList.length > 0 && liveList[liveList.length - 1]?.time === nextBar.time) {
      liveList[liveList.length - 1] = nextBar;
    } else {
      liveList.push(nextBar);
    }

    const palette = getSchemePalette(colorSchemeRef.current);
    const utcTime = toUtcTimestamp(nextBar.time);

    candleSeries.update({
      time: utcTime,
      open: nextBar.open,
      high: nextBar.high,
      low: nextBar.low,
      close: nextBar.close,
    });

    volumeSeries.update({
      time: utcTime,
      value: nextBar.volume,
      color: nextBar.close >= nextBar.open ? palette.volUp : palette.volDown,
    });

    const tailWindow = liveList.slice(-60);
    const updateMaTail = (
      series: ISeriesApi<"Line", Time> | null,
      period: number,
    ) => {
      if (!series) {
        return;
      }
      const smaTail = calculateSmaSeries(tailWindow, period);
      const lastSma = smaTail[smaTail.length - 1];
      if (lastSma) {
        series.update({
          time: toUtcTimestamp(lastSma.time),
          value: lastSma.value,
        });
      }
    };

    updateMaTail(maSeriesRefs.current.ma5, 5);
    updateMaTail(maSeriesRefs.current.ma20, 20);
    updateMaTail(maSeriesRefs.current.ma60, 60);
  }, [assetClass, liveCryptoQuote, interval]);

  const latestLegendCandle = useMemo<CandlePoint | null>(() => {
    const baseLast = candles[candles.length - 1];
    if (!baseLast) {
      return null;
    }

    if (
      assetClass !== ASSET_CLASS.CRYPTO ||
      !liveCryptoQuote ||
      !Number.isFinite(liveCryptoQuote.price) ||
      liveCryptoQuote.price <= 0 ||
      !Number.isFinite(liveCryptoQuote.updatedAt)
    ) {
      return baseLast;
    }

    const livePrice = liveCryptoQuote.price;
    const bucketTime = getCandleBucketTime(liveCryptoQuote.updatedAt, interval);
    if (bucketTime < baseLast.time) {
      return baseLast;
    }

    if (bucketTime === baseLast.time) {
      return {
        ...baseLast,
        high: Math.max(baseLast.high, livePrice),
        low: Math.min(baseLast.low, livePrice),
        close: livePrice,
      };
    }

    return {
      time: bucketTime,
      open: baseLast.close,
      high: Math.max(baseLast.close, livePrice),
      low: Math.min(baseLast.close, livePrice),
      close: livePrice,
      volume: 0,
    };
  }, [candles, assetClass, liveCryptoQuote, interval]);

  const hoveredCandle =
    hoveredState?.seriesKey === seriesKey ? hoveredState.candle : null;
  const activeLegendCandle = hoveredCandle ?? latestLegendCandle;
  const hasLegendData = activeLegendCandle !== null && candles.length > 0;
  const isLegendUp =
    activeLegendCandle !== null &&
    activeLegendCandle.close >= activeLegendCandle.open;

  return (
    <div className="flex flex-col bg-terminal-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-terminal-border bg-terminal-surface px-3 py-2">
        <div
          role="group"
          aria-label="차트 타임프레임 선택"
          className="flex flex-wrap items-center gap-1"
        >
          {availableIntervals.map((item) => {
            const isSelected = item === interval;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onIntervalChange(item)}
                aria-pressed={isSelected}
                className={cn(
                  "cursor-pointer rounded-[3px] border px-2 py-1 font-mono text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                  isSelected
                    ? "border-accent-border/60 bg-accent-subtle text-accent"
                    : "border-transparent text-terminal-secondary hover:bg-terminal-elevated/60 hover:text-terminal-primary",
                )}
              >
                {CANDLE_INTERVAL_LABEL[item]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isLoadingMore ? (
            <span className="mr-1 font-mono text-[11px] text-terminal-secondary">
              과거 데이터 로드 중...
            </span>
          ) : null}

          {MA_SERIES_CONFIG.map((ma) => {
            const isVisible = maVisibility[ma.key];
            return (
              <button
                key={ma.key}
                type="button"
                onClick={() => onToggleMa(ma.key)}
                aria-pressed={isVisible}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] border px-2 py-1 font-mono text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                  isVisible
                    ? "border-terminal-border bg-terminal-elevated text-terminal-primary"
                    : "border-transparent bg-transparent text-terminal-secondary hover:border-terminal-border hover:text-terminal-primary",
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-[2px] w-2.5 shrink-0"
                  style={{
                    backgroundColor: ma.color,
                    opacity: isVisible ? 1 : 0.35,
                  }}
                />
                <span>{ma.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        aria-live="off"
        className="flex min-h-7 flex-wrap items-center gap-x-4 gap-y-1 border-b border-terminal-border-subtle bg-terminal-panel px-3 py-1 font-mono text-[11px] tabular-nums"
      >
        <span className="text-terminal-secondary">
          O{" "}
          <span
            className={cn(
              "font-medium",
              hasLegendData
                ? isLegendUp
                  ? "text-up"
                  : "text-down"
                : "text-terminal-secondary",
            )}
          >
            {hasLegendData && activeLegendCandle
              ? formatPrice(activeLegendCandle.open, currency, assetClass, {
                  shouldShowSymbol: false,
                })
              : "-"}
          </span>
        </span>
        <span className="text-terminal-secondary">
          H{" "}
          <span
            className={cn(
              "font-medium",
              hasLegendData
                ? isLegendUp
                  ? "text-up"
                  : "text-down"
                : "text-terminal-secondary",
            )}
          >
            {hasLegendData && activeLegendCandle
              ? formatPrice(activeLegendCandle.high, currency, assetClass, {
                  shouldShowSymbol: false,
                })
              : "-"}
          </span>
        </span>
        <span className="text-terminal-secondary">
          L{" "}
          <span
            className={cn(
              "font-medium",
              hasLegendData
                ? isLegendUp
                  ? "text-up"
                  : "text-down"
                : "text-terminal-secondary",
            )}
          >
            {hasLegendData && activeLegendCandle
              ? formatPrice(activeLegendCandle.low, currency, assetClass, {
                  shouldShowSymbol: false,
                })
              : "-"}
          </span>
        </span>
        <span className="text-terminal-secondary">
          C{" "}
          <span
            className={cn(
              "font-medium",
              hasLegendData
                ? isLegendUp
                  ? "text-up"
                  : "text-down"
                : "text-terminal-secondary",
            )}
          >
            {hasLegendData && activeLegendCandle
              ? formatPrice(activeLegendCandle.close, currency, assetClass, {
                  shouldShowSymbol: false,
                })
              : "-"}
          </span>
        </span>
        <span className="text-terminal-secondary">
          Vol{" "}
          <span
            className={cn(
              "font-medium",
              hasLegendData ? "text-terminal-primary" : "text-terminal-secondary",
            )}
          >
            {hasLegendData && activeLegendCandle
              ? formatVolume(activeLegendCandle.volume)
              : "-"}
          </span>
        </span>
      </div>

      <div className="relative h-[448px] w-full overflow-hidden bg-terminal-panel">
        <div
          ref={containerRef}
          aria-label={`${symbol} 캔들스틱 차트`}
          className="absolute inset-0"
        />

        {isLoading && candles.length === 0 ? (
          <div className="absolute inset-0 z-20 flex flex-col justify-between bg-terminal-panel p-4">
            <Skeleton className="h-6 w-64" />
            <div className="flex flex-1 items-end gap-1.5 py-6">
              {Array.from({ length: 24 }).map((_, idx) => (
                <Skeleton
                  key={idx}
                  className="flex-1"
                  style={{ height: `${28 + ((idx * 19) % 60)}%` }}
                />
              ))}
            </div>
            <Skeleton className="h-4 w-full" />
          </div>
        ) : null}

        {isError && candles.length === 0 ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-terminal-panel px-4 text-center">
            <p className="text-sm font-semibold text-terminal-primary">
              차트 데이터를 불러오지 못했습니다.
            </p>
            <p className="text-xs text-terminal-secondary">
              잠시 후 다시 시도하거나 다른 타임프레임을 선택해 주세요.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>다시 시도</span>
            </Button>
          </div>
        ) : null}

        {!isLoading && !isError && candles.length === 0 ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-terminal-panel px-4 text-center">
            <p className="text-sm font-semibold text-terminal-primary">
              표시할 캔들 데이터가 없습니다.
            </p>
            <p className="mt-1 text-xs text-terminal-secondary">
              다른 타임프레임을 선택해 주세요.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
