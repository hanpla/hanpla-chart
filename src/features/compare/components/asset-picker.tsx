"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { Check, CornerDownLeft, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/use-debounce";
import {
  CRYPTO_SEED_NAMES,
  findStockUniverseItem,
} from "@/lib/market/constants";
import {
  ASSET_CLASS,
  CURRENCY,
  parseCanonicalSymbol,
  searchResultItemSchema,
} from "@/lib/market/schema";
import type { SearchResultItem } from "@/lib/market/schema";
import { cn } from "@/lib/utils";

import {
  ASSET_CLASS_BADGE_CLASS,
  ASSET_CLASS_SHORT_LABEL,
  MAX_COMPARE_SYMBOLS,
  QUICK_PICK_SYMBOLS,
} from "../constants";

export type AssetPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedSymbols: readonly string[];
  onSelectSymbol: (symbol: string) => void;
};

const searchResponseSchema = z.object({
  results: z.array(searchResultItemSchema),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

const fetchAssetSearch = async (query: string): Promise<SearchResultItem[]> => {
  const response = await fetch(
    `/api/market/search?q=${encodeURIComponent(query)}`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(`Search request failed (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  return searchResponseSchema.parse(rawJson).results;
};

const resolveQuickPickItem = (rawSymbol: string): SearchResultItem | null => {
  const parsed = parseCanonicalSymbol(rawSymbol);
  if (!parsed) {
    return null;
  }

  const stock = findStockUniverseItem(parsed.symbol);
  if (stock) {
    return {
      symbol: stock.symbol,
      code: stock.code,
      name: stock.name,
      englishName: stock.englishName,
      assetClass: stock.assetClass,
      currency: stock.currency,
      exchange: stock.exchange,
      yahooSymbol: stock.yahooSymbol,
    };
  }

  if (parsed.assetClass === ASSET_CLASS.CRYPTO) {
    const seed = CRYPTO_SEED_NAMES[parsed.code];
    return {
      symbol: parsed.symbol,
      code: parsed.code,
      name: seed?.name ?? parsed.code,
      englishName: seed?.englishName ?? parsed.code,
      assetClass: ASSET_CLASS.CRYPTO,
      currency: CURRENCY.KRW,
      exchange: "Upbit",
    };
  }

  return {
    symbol: parsed.symbol,
    code: parsed.code,
    name: parsed.code,
    englishName: parsed.code,
    assetClass: parsed.assetClass,
    currency:
      parsed.assetClass === ASSET_CLASS.US_STOCK ? CURRENCY.USD : CURRENCY.KRW,
  };
};

export function AssetPicker({
  open,
  onOpenChange,
  selectedSymbols,
  onSelectSymbol,
}: AssetPickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebounce(trimmedQuery, 200);
  const isSearchMode = trimmedQuery.length > 0;
  const isAtCapacity = selectedSymbols.length >= MAX_COMPARE_SYMBOLS;

  const selectedSet = useMemo(
    () => new Set(selectedSymbols),
    [selectedSymbols],
  );

  const {
    data: searchResults = [],
    isLoading: isSearchLoading,
    isFetching: isSearchFetching,
    isError: isSearchError,
  } = useQuery({
    queryKey: ["compare", "search", debouncedQuery],
    queryFn: () => fetchAssetSearch(debouncedQuery),
    enabled: open && debouncedQuery.length > 0,
    staleTime: 60_000,
    placeholderData: (previousData) =>
      debouncedQuery.length > 0 ? previousData : undefined,
  });

  const quickPickItems = useMemo(() => {
    const items: SearchResultItem[] = [];
    for (const symbol of QUICK_PICK_SYMBOLS) {
      const meta = resolveQuickPickItem(symbol);
      if (meta) {
        items.push(meta);
      }
    }
    return items;
  }, []);

  const displayedItems = isSearchMode ? searchResults : quickPickItems;
  const clampedActiveIndex =
    displayedItems.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), displayedItems.length - 1);
  const activeItem =
    clampedActiveIndex >= 0 ? displayedItems[clampedActiveIndex] : undefined;

  useEffect(() => {
    if (!open || !activeItem) {
      return;
    }
    const element = optionRefs.current.get(activeItem.symbol);
    element?.scrollIntoView({ block: "nearest" });
  }, [open, activeItem]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setActiveIndex(0);
    }
    onOpenChange(nextOpen);
  };

  const handleSelectItem = (item: SearchResultItem) => {
    if (selectedSet.has(item.symbol) || isAtCapacity) {
      return;
    }
    onSelectSymbol(item.symbol);
    handleOpenChange(false);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (displayedItems.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0 ? 0 : (prev + 1) % displayedItems.length,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0
          ? displayedItems.length - 1
          : (prev - 1 + displayedItems.length) % displayedItems.length,
      );
      return;
    }

    if (event.key === "Enter" && activeItem) {
      event.preventDefault();
      handleSelectItem(activeItem);
    }
  };

  const setOptionRef =
    (symbol: string) => (node: HTMLButtonElement | null) => {
      if (node) {
        optionRefs.current.set(symbol, node);
      } else {
        optionRefs.current.delete(symbol);
      }
    };

  const isDebouncing = trimmedQuery !== debouncedQuery;
  const shouldShowSkeleton =
    isSearchMode &&
    (isDebouncing ||
      isSearchLoading ||
      (isSearchFetching && searchResults.length === 0));

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
          className="fixed top-[10vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-md border border-[#2c303a] bg-terminal-panel shadow-2xl shadow-black/75 focus:outline-none"
        >
          <Dialog.Title className="sr-only">비교 종목 추가</Dialog.Title>
          <Dialog.Description className="sr-only">
            코인, 미국 주식, 국내 주식 중 비교 차트에 추가할 종목을 검색하여 선택합니다.
          </Dialog.Description>

          <div className="flex items-center gap-2.5 border-b border-terminal-border bg-terminal-surface px-3.5 py-3">
            <Search
              className="h-4 w-4 shrink-0 text-terminal-secondary"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded={open}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="비교할 종목명 또는 티커 검색 (예: ETH, AAPL, KODEX 200)"
              aria-label="비교 종목 검색어 입력"
              aria-autocomplete="list"
              aria-controls="compare-asset-picker-listbox"
              aria-activedescendant={
                activeItem ? `compare-picker-${activeItem.symbol}` : undefined
              }
              maxLength={50}
              className="w-full bg-transparent text-sm text-terminal-primary placeholder:text-terminal-secondary/75 focus:outline-none"
            />
            {query.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(0);
                  inputRef.current?.focus();
                }}
                aria-label="검색어 지우기"
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-terminal-secondary transition-colors hover:bg-terminal-elevated hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="종목 추가 창 닫기"
                className="hidden cursor-pointer rounded-[3px] border border-terminal-border bg-terminal-bg px-1.5 py-0.5 font-mono text-[10px] text-terminal-secondary transition-colors hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 sm:inline-block"
              >
                ESC
              </button>
            </Dialog.Close>
          </div>

          <div
            id="compare-asset-picker-listbox"
            role="listbox"
            aria-label="비교 가능한 종목 목록"
            className="max-h-[380px] overflow-y-auto py-1.5"
          >
            {shouldShowSkeleton ? (
              <div className="space-y-1 py-1">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <Skeleton className="h-5 w-10" />
                      <div className="space-y-1">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-3 w-36" />
                      </div>
                    </div>
                    <Skeleton className="h-3.5 w-14" />
                  </div>
                ))}
              </div>
            ) : isSearchMode && isSearchError ? (
              <div className="px-4 py-8 text-center text-xs text-terminal-secondary">
                검색 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.
              </div>
            ) : displayedItems.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-terminal-secondary">
                &ldquo;{trimmedQuery}&rdquo;에 일치하는 종목이 없습니다.
              </div>
            ) : (
              <div>
                {!isSearchMode ? (
                  <div className="px-3 py-1.5 text-[10px] font-semibold tracking-[0.08em] text-terminal-secondary uppercase">
                    빠른 추가 · 대표 종목
                  </div>
                ) : null}

                {displayedItems.map((item, idx) => {
                  const isActive = idx === clampedActiveIndex;
                  const isAlreadySelected = selectedSet.has(item.symbol);
                  const isDisabled = isAlreadySelected || isAtCapacity;

                  return (
                    <button
                      key={item.symbol}
                      id={`compare-picker-${item.symbol}`}
                      ref={setOptionRef(item.symbol)}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      aria-disabled={isDisabled}
                      disabled={isDisabled}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectItem(item)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 border-l-2 px-3 py-2 text-left transition-colors duration-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/70",
                        isDisabled
                          ? "cursor-not-allowed border-l-transparent opacity-55"
                          : isActive
                            ? "cursor-pointer border-l-accent bg-terminal-elevated text-terminal-primary"
                            : "cursor-pointer border-l-transparent text-terminal-primary hover:bg-terminal-elevated/50",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Badge
                          variant="default"
                          className={cn(
                            "w-10 shrink-0 justify-center font-mono text-[10px] font-semibold tracking-wider",
                            ASSET_CLASS_BADGE_CLASS[item.assetClass],
                          )}
                        >
                          {ASSET_CLASS_SHORT_LABEL[item.assetClass]}
                        </Badge>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-terminal-primary">
                              {item.name}
                            </span>
                            {item.exchange ? (
                              <span className="shrink-0 text-[10px] text-terminal-secondary">
                                {item.exchange}
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate text-[11px] text-terminal-secondary">
                            {item.englishName}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs font-medium text-terminal-secondary tabular-nums">
                          {item.code}
                        </span>
                        {isAlreadySelected ? (
                          <span className="inline-flex items-center gap-1 rounded-[3px] border border-accent-border/60 bg-accent-subtle px-1.5 py-0.5 text-[10px] font-medium text-accent">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>추가됨</span>
                          </span>
                        ) : isActive && !isDisabled ? (
                          <CornerDownLeft
                            className="h-3.5 w-3.5 text-terminal-secondary"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-terminal-border bg-terminal-surface px-3.5 py-2 text-[11px] text-terminal-secondary">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <kbd className="rounded-[3px] border border-terminal-border bg-terminal-elevated px-1 py-0.5 font-mono text-[10px]">
                  ↑↓
                </kbd>
                <span>이동</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded-[3px] border border-terminal-border bg-terminal-elevated px-1 py-0.5 font-mono text-[10px]">
                  ↵
                </kbd>
                <span>추가</span>
              </span>
              <span className="hidden items-center gap-1 sm:flex">
                <kbd className="rounded-[3px] border border-terminal-border bg-terminal-elevated px-1 py-0.5 font-mono text-[10px]">
                  ESC
                </kbd>
                <span>닫기</span>
              </span>
            </div>

            <span className="font-mono text-[11px] tabular-nums">
              {selectedSymbols.length}/{MAX_COMPARE_SYMBOLS} 선택됨
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
