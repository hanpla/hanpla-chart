"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatChangeRate } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

import { MACRO_INDICATOR_ID } from "../schema";
import type { MacroIndicator } from "../schema";

export type MacroTickerItemProps = {
  indicator: MacroIndicator;
};

const TIME_FORMATTER = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const getFearGreedPillClassName = (
  value: number | null,
  subLabel: string | null,
): string => {
  const normalized = subLabel?.toLowerCase() ?? "";

  if (normalized.includes("extreme fear") || (value !== null && value < 25)) {
    return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  }
  if (normalized.includes("fear") || (value !== null && value < 45)) {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  if (normalized.includes("extreme greed") || (value !== null && value > 75)) {
    return "border-emerald-400/50 bg-emerald-500/20 text-emerald-200";
  }
  if (normalized.includes("greed") || (value !== null && value > 55)) {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
  }
  return "border-terminal-border bg-terminal-elevated text-terminal-secondary";
};

const formatFearGreedDelta = (delta: number): string => {
  if (delta > 0) {
    return `+${Math.round(delta)}`;
  }
  if (delta < 0) {
    return `${Math.round(delta)}`;
  }
  return "0";
};

export function MacroTickerItem({ indicator }: MacroTickerItemProps) {
  const isFearGreed = indicator.id === MACRO_INDICATOR_ID.FEAR_GREED;
  const hasChange =
    indicator.changeRate !== null && !indicator.isUnavailable;
  const isPositive = hasChange && (indicator.changeRate ?? 0) > 0;
  const isNegative = hasChange && (indicator.changeRate ?? 0) < 0;

  const statusTooltipText =
    indicator.isUnavailable || indicator.updatedAt === null
      ? "일시적으로 최신 데이터를 불러오지 못했습니다"
      : `마지막 갱신: ${TIME_FORMATTER.format(new Date(indicator.updatedAt))}`;

  return (
    <div className="flex shrink-0 items-center gap-1.5 text-xs leading-none">
      <span className="font-medium text-terminal-secondary">
        {indicator.label}
      </span>

      <span
        className={cn(
          "font-medium tabular-nums",
          indicator.isUnavailable
            ? "text-terminal-secondary"
            : "text-terminal-primary",
        )}
      >
        {indicator.displayValue}
      </span>

      {isFearGreed && !indicator.isUnavailable && indicator.subLabel ? (
        <span
          className={cn(
            "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none",
            getFearGreedPillClassName(indicator.value, indicator.subLabel),
          )}
        >
          {indicator.subLabel}
        </span>
      ) : null}

      {hasChange && indicator.changeRate !== null ? (
        isFearGreed ? (
          indicator.changeRate !== 0 ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums",
                isPositive ? "text-up" : "text-down",
              )}
            >
              <span aria-hidden="true" className="text-[9px]">
                {isPositive ? "▲" : "▼"}
              </span>
              <span>{formatFearGreedDelta(indicator.changeRate)}</span>
            </span>
          ) : null
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums",
              isPositive
                ? "text-up"
                : isNegative
                  ? "text-down"
                  : "text-terminal-secondary",
            )}
          >
            {isPositive || isNegative ? (
              <span aria-hidden="true" className="text-[9px]">
                {isPositive ? "▲" : "▼"}
              </span>
            ) : null}
            <span>{formatChangeRate(indicator.changeRate)}</span>
          </span>
        )
      ) : null}

      {indicator.isStale || indicator.isUnavailable ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`${indicator.label} 상태 안내: ${statusTooltipText}`}
              className="inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-amber-400"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p className="font-medium tabular-nums">{statusTooltipText}</p>
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
