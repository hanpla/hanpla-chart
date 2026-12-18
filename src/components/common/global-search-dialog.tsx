"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import {
  Clock,
  CornerDownLeft,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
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
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import {
  ASSET_CLASS,
  CURRENCY,
  parseCanonicalSymbol,
  searchResultItemSchema,
} from "@/lib/market/schema";
import type {
  AssetClass,
  SearchResultItem,
  UnifiedQuote,
} from "@/lib/market/schema";
import { useWatchlistStore } from "@/lib/preferences/watchlist-store";
import { cn } from "@/lib/utils";

export type GlobalSearchDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const POPULAR_ASSETS = [
  "CRYPTO-BTC",
  "CRYPTO-ETH",
  "US-NVDA",
  "US-QQQ",
  "KR-005930",
  "KR-000660",
] as const;

const ASSET_BADGE_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "COIN",
  [ASSET_CLASS.US_STOCK]: "US",
  [ASSET_CLASS.KR_STOCK]: "KR",
};

const ASSET_BADGE_CLASS: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]:
    "border-amber-500/30 bg-amber-500/15 text-amber-300",
  [ASSET_CLASS.US_STOCK]:
    "border-sky-500/30 bg-sky-500/15 text-sky-300",
  [ASSET_CLASS.KR_STOCK]:
    "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
};

const searchResponseSchema = z.object({
  results: z.array(searchResultItemSchema),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

type NavigableEntry = {
  key: string;
  item: SearchResultItem;
};

const resolveSymbolMeta = (
  rawSymbol: string,
  liveQuotes: Record<string, UnifiedQuote>,
): SearchResultItem | null => {
  const parsed = parseCanonicalSymbol(rawSymbol);
  if (!parsed) {
    return null;
  }

  const live = liveQuotes[parsed.symbol];
  if (live) {
    return {
      symbol: live.symbol,
      code: live.code,
      name: live.name,
      englishName: live.englishName,
      assetClass: live.assetClass,
      currency: live.currency,
      exchange:
        live.assetClass === ASSET_CLASS.CRYPTO
          ? "Upbit"
          : findStockUniverseItem(parsed.symbol)?.exchange,
    };
  }

  const stockItem = findStockUniverseItem(parsed.symbol);
  if (stockItem) {
    return {
      symbol: stockItem.symbol,
      code: stockItem.code,
      name: stockItem.name,
      englishName: stockItem.englishName,
      assetClass: stockItem.assetClass,
      currency: stockItem.currency,
      exchange: stockItem.exchange,
      yahooSymbol: stockItem.yahooSymbol,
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

const fetchMarketSearch = async (query: string): Promise<SearchResultItem[]> => {
  const response = await fetch(
    `/api/market/search?q=${encodeURIComponent(query)}`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(`Search request failed (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  const parsed = searchResponseSchema.parse(rawJson);
  return parsed.results;
};

export function GlobalSearchDialog({
  open,
  onOpenChange,
}: GlobalSearchDialogProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const recentSearches = useWatchlistStore((state) => state.recentSearches);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebounce(trimmedQuery, 200);
  const isSearchMode = trimmedQuery.length > 0;

  const {
    data: searchResults = [],
    isLoading: isSearchLoading,
    isFetching: isSearchFetching,
    isError: isSearchError,
  } = useQuery({
    queryKey: ["market", "search", debouncedQuery],
    queryFn: () => fetchMarketSearch(debouncedQuery),
    enabled: open && debouncedQuery.length > 0,
    staleTime: 60_000,
    placeholderData: (previousData) =>
      debouncedQuery.length > 0 ? previousData : undefined,
  });

  const recentItems = useMemo(() => {
    if (!open) {
      return [];
    }
    const liveQuotes = useRealtimeQuoteStore.getState().quotes;
    const items: SearchResultItem[] = [];
    for (const sym of recentSearches) {
      const meta = resolveSymbolMeta(sym, liveQuotes);
      if (meta) {
        items.push(meta);
      }
    }
    return items;
  }, [open, recentSearches]);

  const popularItems = useMemo(() => {
    if (!open) {
      return [];
    }
    const liveQuotes = useRealtimeQuoteStore.getState().quotes;
    const items: SearchResultItem[] = [];
    for (const sym of POPULAR_ASSETS) {
      const meta = resolveSymbolMeta(sym, liveQuotes);
      if (meta) {
        items.push(meta);
      }
    }
    return items;
  }, [open]);

  const navigableEntries = useMemo<NavigableEntry[]>(() => {
    if (isSearchMode) {
      return searchResults.map((item) => ({
        key: `search-${item.symbol}`,
        item,
      }));
    }

    return [
      ...recentItems.map((item) => ({
        key: `recent-${item.symbol}`,
        item,
      })),
      ...popularItems.map((item) => ({
        key: `popular-${item.symbol}`,
        item,
      })),
    ];
  }, [isSearchMode, searchResults, recentItems, popularItems]);

  const clampedActiveIndex =
    navigableEntries.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), navigableEntries.length - 1);

  const activeEntry =
    clampedActiveIndex >= 0 ? navigableEntries[clampedActiveIndex] : undefined;

  useEffect(() => {
    if (!open || !activeEntry) {
      return;
    }
    const element = optionRefs.current.get(activeEntry.key);
    element?.scrollIntoView({ block: "nearest" });
  }, [open, activeEntry]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setActiveIndex(0);
    }
    onOpenChange(nextOpen);
  };

  const handleSelectItem = (item: SearchResultItem) => {
    useWatchlistStore.getState().addRecentSearch(item.symbol);
    handleOpenChange(false);
    router.push(`/asset/${encodeURIComponent(item.symbol)}`);
  };

  const handleClearRecent = () => {
    useWatchlistStore.getState().clearRecentSearches();
    setActiveIndex(0);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (navigableEntries.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0 ? 0 : (prev + 1) % navigableEntries.length,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0
          ? navigableEntries.length - 1
          : (prev - 1 + navigableEntries.length) % navigableEntries.length,
      );
      return;
    }

    if (event.key === "Enter" && activeEntry) {
      event.preventDefault();
      handleSelectItem(activeEntry.item);
    }
  };

  const setOptionRef =
    (entryKey: string) => (node: HTMLButtonElement | null) => {
      if (node) {
        optionRefs.current.set(entryKey, node);
      } else {
        optionRefs.current.delete(entryKey);
      }
    };

  const renderResultRow = (entry: NavigableEntry, index: number) => {
    const isActive = index === clampedActiveIndex;
    const { item } = entry;

    return (
      <button
        key={entry.key}
        id={`search-option-${entry.key}`}
        ref={setOptionRef(entry.key)}
        type="button"
        role="option"
        aria-selected={isActive}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => handleSelectItem(item)}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors",
          isActive
            ? "bg-terminal-elevated text-terminal-primary"
            : "text-terminal-primary hover:bg-terminal-elevated/60",
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Badge
            variant="default"
            className={cn(
              "w-11 shrink-0 justify-center px-1.5 py-0.5 text-[10px] font-semibold",
              ASSET_BADGE_CLASS[item.assetClass],
            )}
          >
            {ASSET_BADGE_LABEL[item.assetClass]}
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
          <span className="font-mono text-xs font-medium text-terminal-secondary">
            {item.code}
          </span>
          {isActive ? (
            <CornerDownLeft
              className="h-3.5 w-3.5 text-terminal-secondary"
              aria-hidden="true"
            />
          ) : null}
        </div>
      </button>
    );
  };

  const isDebouncing = trimmedQuery !== debouncedQuery;
  const shouldShowSearchSkeleton =
    isSearchMode &&
    (isDebouncing || isSearchLoading || (isSearchFetching && searchResults.length === 0));

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
          className="fixed top-[10vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-terminal-border bg-terminal-panel shadow-2xl focus:outline-none"
        >
          <Dialog.Title className="sr-only">글로벌 종목 검색</Dialog.Title>
          <Dialog.Description className="sr-only">
            코인, 미국 주식, 국내 주식 티커 또는 종목명을 검색하여 상세 페이지로 이동합니다.
          </Dialog.Description>

          <div className="flex items-center gap-2.5 border-b border-terminal-border px-3.5 py-3">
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
              placeholder="종목명 또는 티커 검색 (예: BTC, 엔비디아, 삼성전자, 005930)"
              aria-label="종목 검색어 입력"
              aria-autocomplete="list"
              aria-controls="global-search-listbox"
              aria-activedescendant={
                activeEntry ? `search-option-${activeEntry.key}` : undefined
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
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-terminal-secondary transition-colors hover:bg-terminal-elevated hover:text-terminal-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="검색 닫기"
                className="hidden cursor-pointer rounded border border-terminal-border bg-terminal-bg px-1.5 py-0.5 font-mono text-[10px] text-terminal-secondary transition-colors hover:text-terminal-primary sm:inline-block"
              >
                ESC
              </button>
            </Dialog.Close>
          </div>

          <div
            id="global-search-listbox"
            role="listbox"
            aria-label="검색 결과"
            className="max-h-[380px] overflow-y-auto p-2"
          >
            {isSearchMode ? (
              shouldShowSearchSkeleton ? (
                <div className="space-y-1.5 p-1">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <Skeleton className="h-5 w-11" />
                        <div className="space-y-1">
                          <Skeleton className="h-3.5 w-28" />
                          <Skeleton className="h-3 w-36" />
                        </div>
                      </div>
                      <Skeleton className="h-3.5 w-14" />
                    </div>
                  ))}
                </div>
              ) : isSearchError ? (
                <div className="px-4 py-8 text-center text-xs text-terminal-secondary">
                  검색 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.
                </div>
              ) : navigableEntries.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-terminal-secondary">
                  &ldquo;{trimmedQuery}&rdquo;에 일치하는 종목이 없습니다.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {navigableEntries.map((entry, idx) =>
                    renderResultRow(entry, idx),
                  )}
                </div>
              )
            ) : (
              <div className="space-y-3">
                {recentItems.length > 0 ? (
                  <div>
                    <div className="flex items-center justify-between px-2.5 py-1">
                      <span className="flex items-center gap-1.5 text-[11px] font-medium text-terminal-secondary">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>최근 검색</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleClearRecent}
                        className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-terminal-secondary transition-colors hover:bg-terminal-elevated hover:text-terminal-primary"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>전체 삭제</span>
                      </button>
                    </div>
                    <div className="mt-0.5 space-y-0.5">
                      {recentItems.map((item, idx) =>
                        renderResultRow(
                          { key: `recent-${item.symbol}`, item },
                          idx,
                        ),
                      )}
                    </div>
                  </div>
                ) : null}

                <div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-terminal-secondary">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>인기 종목</span>
                  </div>
                  <div className="mt-0.5 space-y-0.5">
                    {popularItems.map((item, idx) =>
                      renderResultRow(
                        { key: `popular-${item.symbol}`, item },
                        recentItems.length + idx,
                      ),
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-terminal-border bg-terminal-bg/60 px-3.5 py-2 text-[11px] text-terminal-secondary">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-terminal-border bg-terminal-elevated px-1 py-0.5 font-mono text-[10px]">
                  ↑↓
                </kbd>
                <span>이동</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-terminal-border bg-terminal-elevated px-1 py-0.5 font-mono text-[10px]">
                  ↵
                </kbd>
                <span>선택</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-terminal-border bg-terminal-elevated px-1 py-0.5 font-mono text-[10px]">
                  ESC
                </kbd>
                <span>닫기</span>
              </span>
            </div>
            <span className="hidden sm:inline">코인 · 미국 · 국내 통합 검색</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
