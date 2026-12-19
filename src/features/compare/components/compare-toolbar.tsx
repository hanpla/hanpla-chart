"use client";

import { Check, Link2, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  CRYPTO_SEED_NAMES,
  findStockUniverseItem,
} from "@/lib/market/constants";
import { ASSET_CLASS, parseCanonicalSymbol } from "@/lib/market/schema";
import type { AssetClass } from "@/lib/market/schema";
import { cn } from "@/lib/utils";

import {
  ASSET_CLASS_SHORT_LABEL,
  COMPARE_PRESETS,
  COMPARE_RANGE_OPTIONS,
  MAX_COMPARE_SYMBOLS,
} from "../constants";
import type { CompareRange, CompareSeries } from "../schema";

export type CompareToolbarProps = {
  selectedSymbols: readonly string[];
  seriesBySymbol: ReadonlyMap<string, CompareSeries>;
  colorBySymbol: ReadonlyMap<string, string>;
  hiddenSymbols: ReadonlySet<string>;
  range: CompareRange;
  canAddMore: boolean;
  onRangeChange: (range: CompareRange) => void;
  onApplyPreset: (symbols: readonly string[]) => void;
  onToggleVisibility: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => void;
  onOpenPicker: () => void;
};

type ChipMeta = {
  code: string;
  name: string;
  assetClass: AssetClass;
};

const resolveChipMeta = (
  rawSymbol: string,
  seriesBySymbol: ReadonlyMap<string, CompareSeries>,
): ChipMeta => {
  const series = seriesBySymbol.get(rawSymbol);
  if (series) {
    return {
      code: series.code,
      name: series.name,
      assetClass: series.assetClass,
    };
  }

  const parsed = parseCanonicalSymbol(rawSymbol);
  if (parsed) {
    const stock = findStockUniverseItem(parsed.symbol);
    if (stock) {
      return {
        code: stock.code,
        name: stock.name,
        assetClass: stock.assetClass,
      };
    }

    if (parsed.assetClass === ASSET_CLASS.CRYPTO) {
      const seed = CRYPTO_SEED_NAMES[parsed.code];
      return {
        code: parsed.code,
        name: seed?.name ?? parsed.code,
        assetClass: ASSET_CLASS.CRYPTO,
      };
    }

    return {
      code: parsed.code,
      name: parsed.code,
      assetClass: parsed.assetClass,
    };
  }

  return {
    code: rawSymbol,
    name: rawSymbol,
    assetClass: ASSET_CLASS.US_STOCK,
  };
};

const isSameSymbolSet = (
  first: readonly string[],
  second: readonly string[],
): boolean => {
  if (first.length !== second.length) {
    return false;
  }
  const secondSet = new Set(second);
  return first.every((symbol) => secondSet.has(symbol));
};

export function CompareToolbar({
  selectedSymbols,
  seriesBySymbol,
  colorBySymbol,
  hiddenSymbols,
  range,
  canAddMore,
  onRangeChange,
  onApplyPreset,
  onToggleVisibility,
  onRemoveSymbol,
  onOpenPicker,
}: CompareToolbarProps) {
  const [isCopied, setIsCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyLink = async () => {
    const url = window.location.href;
    let hasCopied = false;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(url);
        hasCopied = true;
      }
    } catch (error: unknown) {
      console.warn("[compare-toolbar] Clipboard API write failed:", error);
    }

    if (!hasCopied) {
      try {
        const tempInput = document.createElement("textarea");
        tempInput.value = url;
        tempInput.setAttribute("readonly", "");
        tempInput.style.position = "fixed";
        tempInput.style.opacity = "0";
        document.body.appendChild(tempInput);
        tempInput.select();
        hasCopied = document.execCommand("copy");
        document.body.removeChild(tempInput);
      } catch (fallbackError: unknown) {
        console.warn("[compare-toolbar] Fallback copy failed:", fallbackError);
      }
    }

    if (hasCopied) {
      setIsCopied(true);
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setIsCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  const canRemove = selectedSymbols.length > 1;

  return (
    <div className="border-b border-terminal-border bg-terminal-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-terminal-border-subtle px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <h1 className="text-sm font-semibold tracking-tight text-terminal-primary sm:text-base">
              이종 자산 수익률 비교
            </h1>
            <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-terminal-secondary tabular-nums">
              0.00% 정규화 · {selectedSymbols.length}/{MAX_COMPARE_SYMBOLS}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-terminal-secondary">
            코인 · 미국 주식 · 국내 주식을 동일 기준일 누적 수익률(%) 곡선으로 비교합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="비교 기간 선택"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-[4px] border border-terminal-border bg-terminal-bg p-0.5"
          >
            {COMPARE_RANGE_OPTIONS.map((option) => {
              const isSelected = option.value === range;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onRangeChange(option.value)}
                  aria-pressed={isSelected}
                  title={option.description}
                  className={cn(
                    "cursor-pointer rounded-[3px] border px-2 py-1 font-mono text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                    isSelected
                      ? "border-accent-border/70 bg-accent-subtle text-accent"
                      : "border-transparent text-terminal-secondary hover:bg-terminal-elevated/60 hover:text-terminal-primary",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyLink}
            aria-label="현재 비교 차트 링크 복사"
            className={cn(
              "h-8 rounded border-terminal-border bg-terminal-panel px-2.5 text-[11px]",
              isCopied &&
                "border-accent-border bg-accent-subtle text-accent",
            )}
          >
            {isCopied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>복사됨</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>링크 복사</span>
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 px-4 py-2.5 sm:px-5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="선택된 비교 종목"
          className="flex flex-wrap items-center gap-1.5"
        >
          {selectedSymbols.map((symbol) => {
            const meta = resolveChipMeta(symbol, seriesBySymbol);
            const color = colorBySymbol.get(symbol) ?? "#E5A93C";
            const isHidden = hiddenSymbols.has(symbol);

            return (
              <div
                key={symbol}
                className={cn(
                  "inline-flex items-center rounded-[3px] border bg-terminal-panel transition-opacity duration-150",
                  isHidden
                    ? "border-terminal-border-subtle opacity-45"
                    : "border-terminal-border",
                )}
              >
                <button
                  type="button"
                  onClick={() => onToggleVisibility(symbol)}
                  aria-pressed={!isHidden}
                  title={
                    isHidden
                      ? `${meta.name} 차트 표시`
                      : `${meta.name} 차트 숨기기`
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 px-2 py-1 text-left text-[11px] transition-colors hover:bg-terminal-elevated/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/70"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="max-w-[100px] truncate font-medium text-terminal-primary">
                    {meta.name}
                  </span>
                  <span className="hidden font-mono text-[10px] text-terminal-secondary sm:inline">
                    {meta.code}
                  </span>
                  <span className="rounded-[2px] border border-terminal-border bg-terminal-surface px-1 py-0.5 font-mono text-[9px] leading-none text-terminal-secondary">
                    {ASSET_CLASS_SHORT_LABEL[meta.assetClass]}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveSymbol(symbol)}
                  disabled={!canRemove}
                  aria-label={`${meta.name} 비교에서 제거`}
                  title={
                    canRemove
                      ? `${meta.name} 제거`
                      : "최소 1개 종목이 필요합니다."
                  }
                  className={cn(
                    "inline-flex h-6 w-6 items-center justify-center border-l border-terminal-border-subtle text-terminal-secondary transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/70",
                    canRemove
                      ? "cursor-pointer hover:bg-terminal-elevated hover:text-terminal-primary"
                      : "cursor-not-allowed opacity-35",
                  )}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenPicker}
            disabled={!canAddMore}
            className="h-7 rounded-[3px] border-dashed border-terminal-border bg-terminal-bg px-2.5 text-[11px] text-terminal-secondary hover:border-accent-border hover:bg-accent-subtle/40 hover:text-accent disabled:opacity-45"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>
              {canAddMore
                ? "종목 추가"
                : `최대 ${MAX_COMPARE_SYMBOLS}종목`}
            </span>
          </Button>
        </div>

        <div
          role="group"
          aria-label="비교 프리셋"
          className="flex flex-wrap items-center gap-1"
        >
          <span className="mr-1 text-[10px] font-semibold tracking-[0.06em] text-terminal-secondary uppercase">
            프리셋
          </span>
          {COMPARE_PRESETS.map((preset) => {
            const isActivePreset = isSameSymbolSet(
              selectedSymbols,
              preset.symbols,
            );
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.symbols)}
                aria-pressed={isActivePreset}
                title={`${preset.label} (${preset.description})`}
                className={cn(
                  "cursor-pointer rounded-[3px] border px-2 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                  isActivePreset
                    ? "border-accent-border/70 bg-accent-subtle text-accent"
                    : "border-terminal-border bg-terminal-panel text-terminal-secondary hover:border-[#2e323d] hover:text-terminal-primary",
                )}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
