"use client";

import Link from "next/link";
import { memo } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { ASSET_CLASS } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import {
  formatChangeRate,
  formatPrice,
  formatTurnover,
} from "@/lib/math/format-price";
import { useColorSchemeStore } from "@/lib/preferences/color-scheme-store";
import { cn } from "@/lib/utils";

import { ASSET_CLASS_LABEL } from "../constants";
import { getHeatmapTileColors } from "../lib/treemap-layout";
import type { HeatmapWeightBasis, TreemapRect } from "../lib/treemap-layout";

export type MarketHeatmapTileProps = {
  rect: TreemapRect;
  snapshotQuote: UnifiedQuote;
  weightBasis: HeatmapWeightBasis;
  onNavigate?: () => void;
};

const getRateIndicator = (formattedRate: string) => {
  if (formattedRate.startsWith("+")) {
    return { arrow: "▲", directionLabel: "상승" as const, trend: "up" as const };
  }
  if (formattedRate.startsWith("-")) {
    return { arrow: "▼", directionLabel: "하락" as const, trend: "down" as const };
  }
  return { arrow: "", directionLabel: "보합" as const, trend: "flat" as const };
};

function MarketHeatmapTileInner({
  rect,
  snapshotQuote,
  weightBasis,
  onNavigate,
}: MarketHeatmapTileProps) {
  // Subscribe only to this symbol so live WS ticks never re-render sibling tiles or recompute layout.
  const liveQuote = useRealtimeQuoteStore(
    (state) => state.quotes[snapshotQuote.symbol],
  );
  const colorScheme = useColorSchemeStore((state) => state.colorScheme);
  const quote = liveQuote ?? snapshotQuote;

  const colors = getHeatmapTileColors(quote.changeRate, colorScheme);
  const formattedPrice = formatPrice(
    quote.price,
    quote.currency,
    quote.assetClass,
  );
  const formattedRate = formatChangeRate(quote.changeRate);
  const formattedTurnover = formatTurnover(quote.turnover, quote.currency);
  const hasMarketCap =
    typeof quote.marketCap === "number" &&
    Number.isFinite(quote.marketCap) &&
    quote.marketCap > 0;
  const formattedMarketCap = hasMarketCap
    ? formatTurnover(quote.marketCap ?? 0, quote.currency)
    : null;
  const formattedShare = rect.sharePercent.toFixed(1);
  const { arrow, directionLabel, trend } = getRateIndicator(formattedRate);

  const isKrStock = quote.assetClass === ASSET_CLASS.KR_STOCK;
  const primaryLabel = isKrStock ? quote.name : quote.code;
  const secondaryLabel = isKrStock ? quote.code : quote.name;

  const innerWidth = Math.max(0, rect.width - 2);
  const innerHeight = Math.max(0, rect.height - 2);

  const isExtraLarge = innerWidth >= 180 && innerHeight >= 110;
  const isLarge = innerWidth >= 96 && innerHeight >= 64;
  const isMedium = !isLarge && innerWidth >= 58 && innerHeight >= 42;
  const isSmall = !isLarge && !isMedium && innerWidth >= 34 && innerHeight >= 24;

  const signedRateWithArrow = arrow ? `${arrow} ${formattedRate}` : formattedRate;
  const turnoverLabel =
    quote.assetClass === ASSET_CLASS.CRYPTO ? "24h 거래대금" : "거래대금";
  const weightBasisText =
    weightBasis === "marketCap"
      ? "시가총액"
      : quote.assetClass === ASSET_CLASS.CRYPTO
        ? "24h 거래대금"
        : "거래대금 대체";

  const ariaLabel = `${quote.name} (${quote.code}) 현재가 ${formattedPrice}, 등락률 ${directionLabel} ${formattedRate}, 면적 비중 ${formattedShare}% — 상세 차트로 이동`;

  return (
    <div
      style={{
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      }}
      className="absolute p-px"
    >
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>
          <Link
            href={`/asset/${encodeURIComponent(quote.symbol)}`}
            onClick={onNavigate}
            aria-label={ariaLabel}
            style={{
              backgroundColor: colors.backgroundColor,
              borderColor: colors.borderColor,
              color: colors.textColor,
            }}
            className={cn(
              "group relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[2px] border text-center transition-[border-color,filter] duration-150 ease-out",
              "hover:z-10 hover:border-[#F8FAFC]/85 hover:brightness-110",
              "focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] focus-visible:ring-inset",
              isLarge ? "px-2 py-1.5" : isMedium ? "px-1 py-0.5" : "px-0.5",
            )}
          >
            {isLarge ? (
              <>
                <span
                  className={cn(
                    "max-w-full truncate font-semibold leading-tight tracking-tight",
                    !isKrStock && "font-mono",
                    isExtraLarge ? "text-base" : "text-[13px]",
                  )}
                >
                  {primaryLabel}
                </span>
                <span
                  style={{ color: colors.mutedTextColor }}
                  className={cn(
                    "mt-0.5 max-w-full truncate leading-tight",
                    isKrStock && "font-mono tabular-nums",
                    isExtraLarge ? "text-xs" : "text-[10px]",
                  )}
                >
                  {secondaryLabel}
                </span>
                <span
                  className={cn(
                    "mt-1 max-w-full truncate font-mono font-semibold leading-none tabular-nums",
                    isExtraLarge ? "text-sm" : "text-[11px]",
                  )}
                >
                  {signedRateWithArrow}
                </span>
              </>
            ) : isMedium ? (
              <>
                <span
                  className={cn(
                    "max-w-full truncate text-[11px] font-semibold leading-tight tracking-tight",
                    !isKrStock && "font-mono",
                  )}
                >
                  {primaryLabel}
                </span>
                <span className="mt-0.5 max-w-full truncate font-mono text-[10px] font-medium leading-none tabular-nums">
                  {formattedRate}
                </span>
              </>
            ) : isSmall ? (
              <span
                className={cn(
                  "max-w-full truncate text-[10px] font-semibold leading-none tracking-tight",
                  !isKrStock && "font-mono",
                )}
              >
                {primaryLabel}
              </span>
            ) : null}
          </Link>
        </TooltipTrigger>

        <TooltipContent
          side="top"
          collisionPadding={12}
          className="pointer-events-none z-[60] w-56 rounded border-[#2c303a] bg-terminal-elevated p-2.5 shadow-xl shadow-black/65"
        >
          <div className="flex items-start justify-between gap-2 border-b border-terminal-border pb-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded-[2px] border border-terminal-border bg-terminal-surface px-1 py-px font-mono text-[9px] font-semibold tracking-wider text-terminal-secondary">
                  {ASSET_CLASS_LABEL[quote.assetClass]}
                </span>
                <span className="truncate text-xs font-semibold text-terminal-primary">
                  {quote.name}
                </span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-terminal-secondary">
                {quote.code}
                {quote.englishName && quote.englishName !== quote.name
                  ? ` · ${quote.englishName}`
                  : ""}
              </div>
            </div>
          </div>

          <dl className="mt-1.5 space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-terminal-secondary">현재가</dt>
              <dd className="font-mono font-medium text-terminal-primary tabular-nums">
                {formattedPrice}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-terminal-secondary">등락률</dt>
              <dd
                className={cn(
                  "font-mono font-semibold tabular-nums",
                  trend === "up"
                    ? "text-up"
                    : trend === "down"
                      ? "text-down"
                      : "text-terminal-secondary",
                )}
              >
                {signedRateWithArrow}
              </dd>
            </div>
            {formattedMarketCap ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-terminal-secondary">시가총액</dt>
                <dd className="font-mono text-terminal-primary tabular-nums">
                  {formattedMarketCap}
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2">
              <dt className="text-terminal-secondary">{turnoverLabel}</dt>
              <dd className="font-mono text-terminal-primary tabular-nums">
                {formattedTurnover}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-terminal-border-subtle pt-1">
              <dt className="text-terminal-secondary">
                면적 비중{" "}
                <span className="text-[10px] text-terminal-secondary">
                  ({weightBasisText})
                </span>
              </dt>
              <dd className="font-mono font-medium text-terminal-primary tabular-nums">
                {formattedShare}%
              </dd>
            </div>
          </dl>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

export const MarketHeatmapTile = memo(MarketHeatmapTileInner);
