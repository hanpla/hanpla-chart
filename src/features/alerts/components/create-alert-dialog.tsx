"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import Big from "big.js";
import { AlertTriangle, Bell, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/use-debounce";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import {
  ALERT_CONDITION,
  ALERT_CONDITION_LABEL,
  ALERT_CONDITION_SYMBOL,
  MAX_ALERT_MEMO_LENGTH,
  MAX_PRICE_ALERTS,
} from "@/lib/alerts/schema";
import type { AlertCondition, AlertCreateTarget } from "@/lib/alerts/schema";
import {
  CRYPTO_SEED_NAMES,
  findStockUniverseItem,
} from "@/lib/market/constants";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import {
  ASSET_CLASS,
  assetSummarySchema,
  CURRENCY,
  parseCanonicalSymbol,
  searchResultItemSchema,
} from "@/lib/market/schema";
import type {
  AssetClass,
  Currency,
  SearchResultItem,
  UnifiedQuote,
} from "@/lib/market/schema";
import { calculateChangeRate, toBig } from "@/lib/math/decimal";
import { formatChangeRate, formatPrice } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

type SelectedAlertAsset = {
  symbol: string;
  code: string;
  name: string;
  assetClass: AssetClass;
  currency: Currency;
  fallbackPrice?: number;
};

const QUICK_PICK_SYMBOLS = [
  "CRYPTO-BTC",
  "CRYPTO-ETH",
  "US-NVDA",
  "US-QQQ",
  "KR-005930",
  "KR-000660",
] as const;

const PRESET_PERCENTS = [-5, -2, 2, 5] as const;

const ASSET_BADGE_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "COIN",
  [ASSET_CLASS.US_STOCK]: "US",
  [ASSET_CLASS.KR_STOCK]: "KR",
} as const;

const searchResponseSchema = z.object({
  results: z.array(searchResultItemSchema),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

const summaryApiResponseSchema = z.object({
  summary: assetSummarySchema,
  usdKrwRate: z.number().nullable(),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

const resolveAssetMetadata = (
  target: AlertCreateTarget,
  quotes: Record<string, UnifiedQuote>,
): SelectedAlertAsset | null => {
  if (!target?.symbol) {
    return null;
  }

  const parsed = parseCanonicalSymbol(target.symbol);
  const symbol = parsed ? parsed.symbol : target.symbol.trim().toUpperCase();
  if (symbol.length === 0) {
    return null;
  }

  const live = quotes[symbol];
  const stockItem = findStockUniverseItem(symbol);
  const fallbackAssetClass =
    target.assetClass ??
    live?.assetClass ??
    stockItem?.assetClass ??
    parsed?.assetClass ??
    ASSET_CLASS.CRYPTO;
  const fallbackCode =
    target.code ?? live?.code ?? stockItem?.code ?? parsed?.code ?? symbol;
  const cryptoSeed =
    fallbackAssetClass === ASSET_CLASS.CRYPTO
      ? CRYPTO_SEED_NAMES[fallbackCode.toUpperCase()]
      : undefined;
  const fallbackCurrency =
    target.currency ??
    live?.currency ??
    stockItem?.currency ??
    (fallbackAssetClass === ASSET_CLASS.US_STOCK
      ? CURRENCY.USD
      : CURRENCY.KRW);
  const fallbackName =
    target.name ?? live?.name ?? stockItem?.name ?? cryptoSeed?.name ?? fallbackCode;

  const fallbackPrice =
    typeof target.currentPrice === "number" &&
    Number.isFinite(target.currentPrice) &&
    target.currentPrice > 0
      ? target.currentPrice
      : undefined;

  return {
    symbol,
    code: fallbackCode.toUpperCase(),
    name: fallbackName,
    assetClass: fallbackAssetClass,
    currency: fallbackCurrency,
    fallbackPrice,
  };
};

const resolveQuickPickItem = (
  rawSymbol: string,
  quotes: Record<string, UnifiedQuote>,
): SearchResultItem | null => {
  const parsed = parseCanonicalSymbol(rawSymbol);
  if (!parsed) {
    return null;
  }

  const live = quotes[parsed.symbol];
  if (live) {
    return {
      symbol: live.symbol,
      code: live.code,
      name: live.name,
      englishName: live.englishName,
      assetClass: live.assetClass,
      currency: live.currency,
    };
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

  return null;
};

const fetchMarketSearch = async (query: string): Promise<SearchResultItem[]> => {
  const response = await fetch(
    `/api/market/search?q=${encodeURIComponent(query)}`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(`Search failed (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  return searchResponseSchema.parse(rawJson).results;
};

const fetchAssetSummaryPrice = async (symbol: string): Promise<UnifiedQuote> => {
  const response = await fetch(
    `/api/assets/${encodeURIComponent(symbol)}/summary`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(`Summary fetch failed (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  const parsed = summaryApiResponseSchema.parse(rawJson);

  useRealtimeQuoteStore.getState().hydrateSnapshot({
    quotes: [parsed.summary.quote],
    usdKrwRate: parsed.usdKrwRate,
  });

  return parsed.summary.quote;
};

const computePresetPriceString = (
  currentPrice: number,
  percentDelta: number,
  currency: Currency,
  assetClass: AssetClass,
): string | null => {
  const base = toBig(currentPrice);
  if (!base || base.lte(0)) {
    return null;
  }

  const multiplier = new Big(1).plus(new Big(percentDelta).div(100));
  const rawTarget = base.times(multiplier);
  if (rawTarget.lte(0)) {
    return null;
  }

  if (currency === CURRENCY.KRW && assetClass === ASSET_CLASS.KR_STOCK) {
    return rawTarget.toFixed(0, Big.roundHalfUp);
  }

  if (currency === CURRENCY.KRW) {
    if (rawTarget.gte(1000)) {
      return rawTarget.toFixed(0, Big.roundHalfUp);
    }
    if (rawTarget.gte(100)) {
      return rawTarget.toFixed(1, Big.roundHalfUp);
    }
    if (rawTarget.gte(1)) {
      return rawTarget.toFixed(2, Big.roundHalfUp);
    }
    const dp = Math.min(10, Math.max(0, 5 - rawTarget.e));
    return rawTarget.toFixed(dp, Big.roundHalfUp).replace(/\.?0+$/, "");
  }

  if (rawTarget.gte(1)) {
    return rawTarget.toFixed(2, Big.roundHalfUp);
  }
  const usdFraction = rawTarget.lt("0.0001")
    ? rawTarget.toFixed(6, Big.roundHalfUp)
    : rawTarget.toFixed(4, Big.roundHalfUp);
  return usdFraction.replace(/(\.\d{2,}?)0+$/, "$1");
};

const parseTargetPriceInput = (rawValue: string): Big | null => {
  const normalized = rawValue.replace(/,/g, "").replace(/\s+/g, "");
  if (normalized.length === 0) {
    return null;
  }
  return toBig(normalized);
};

type CreateAlertFormProps = {
  initialTarget: AlertCreateTarget;
  onClose: () => void;
};

function CreateAlertForm({ initialTarget, onClose }: CreateAlertFormProps) {
  const priceInputRef = useRef<HTMLInputElement | null>(null);
  const alertsCount = useAlertsStore((state) => state.alerts.length);
  const addAlert = useAlertsStore((state) => state.addAlert);

  const [selectedAsset, setSelectedAsset] = useState<SelectedAlertAsset | null>(
    () =>
      resolveAssetMetadata(
        initialTarget,
        useRealtimeQuoteStore.getState().quotes,
      ),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [condition, setCondition] = useState<AlertCondition>(
    ALERT_CONDITION.GTE,
  );
  const [targetPriceInput, setTargetPriceInput] = useState("");
  const [memo, setMemo] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedSymbol = selectedAsset?.symbol ?? null;
  const liveQuote = useRealtimeQuoteStore((state) =>
    selectedSymbol ? state.quotes[selectedSymbol] : undefined,
  );

  const debouncedQuery = useDebounce(searchQuery.trim(), 200);
  const isPickerVisible = selectedAsset === null;
  const isSearchMode = debouncedQuery.length > 0;

  const {
    data: searchResults = [],
    isLoading: isSearchLoading,
    isError: isSearchError,
  } = useQuery({
    queryKey: ["market", "search", debouncedQuery],
    queryFn: () => fetchMarketSearch(debouncedQuery),
    enabled: isPickerVisible && isSearchMode,
    staleTime: 60_000,
  });

  const {
    data: fetchedSummaryQuote,
    isLoading: isSummaryLoading,
  } = useQuery({
    queryKey: ["alerts", "asset-summary-quote", selectedSymbol],
    queryFn: () => fetchAssetSummaryPrice(selectedSymbol ?? ""),
    enabled:
      selectedSymbol !== null &&
      liveQuote === undefined &&
      selectedAsset?.fallbackPrice === undefined,
    staleTime: 20_000,
  });

  const quickPickItems = useMemo(() => {
    const quotes = useRealtimeQuoteStore.getState().quotes;
    const items: SearchResultItem[] = [];
    for (const sym of QUICK_PICK_SYMBOLS) {
      const item = resolveQuickPickItem(sym, quotes);
      if (item) {
        items.push(item);
      }
    }
    return items;
  }, []);

  const effectivePrice =
    liveQuote?.price ??
    fetchedSummaryQuote?.price ??
    selectedAsset?.fallbackPrice ??
    null;

  const hasValidCurrentPrice =
    typeof effectivePrice === "number" &&
    Number.isFinite(effectivePrice) &&
    effectivePrice > 0;

  const effectiveName =
    liveQuote?.name ?? fetchedSummaryQuote?.name ?? selectedAsset?.name ?? "";
  const effectiveCode =
    liveQuote?.code ?? fetchedSummaryQuote?.code ?? selectedAsset?.code ?? "";
  const effectiveAssetClass =
    liveQuote?.assetClass ??
    fetchedSummaryQuote?.assetClass ??
    selectedAsset?.assetClass ??
    ASSET_CLASS.CRYPTO;
  const effectiveCurrency =
    liveQuote?.currency ??
    fetchedSummaryQuote?.currency ??
    selectedAsset?.currency ??
    CURRENCY.KRW;

  const parsedTargetBig = parseTargetPriceInput(targetPriceInput);
  const currentPriceBig = hasValidCurrentPrice ? toBig(effectivePrice) : null;

  const isTargetPositive = parsedTargetBig !== null && parsedTargetBig.gt(0);
  const diffPercent =
    isTargetPositive && hasValidCurrentPrice
      ? calculateChangeRate(parsedTargetBig.toNumber(), effectivePrice)
      : null;

  const isAlreadySatisfied =
    isTargetPositive &&
    currentPriceBig !== null &&
    (condition === ALERT_CONDITION.GTE
      ? currentPriceBig.gte(parsedTargetBig)
      : currentPriceBig.lte(parsedTargetBig));

  const isMaxReached = alertsCount >= MAX_PRICE_ALERTS;

  const handleSelectAsset = (item: SearchResultItem) => {
    const live = useRealtimeQuoteStore.getState().quotes[item.symbol];
    setSelectedAsset({
      symbol: item.symbol,
      code: item.code,
      name: item.name,
      assetClass: item.assetClass,
      currency: item.currency,
      fallbackPrice:
        live && Number.isFinite(live.price) && live.price > 0
          ? live.price
          : undefined,
    });
    setSearchQuery("");
    setErrorMessage(null);
    setTargetPriceInput("");
    setTimeout(() => {
      priceInputRef.current?.focus();
    }, 0);
  };

  const handleApplyPreset = (percentDelta: number) => {
    if (!hasValidCurrentPrice) {
      return;
    }
    const nextValue = computePresetPriceString(
      effectivePrice,
      percentDelta,
      effectiveCurrency,
      effectiveAssetClass,
    );
    if (!nextValue) {
      return;
    }
    setTargetPriceInput(nextValue);
    setCondition(
      percentDelta >= 0 ? ALERT_CONDITION.GTE : ALERT_CONDITION.LTE,
    );
    setErrorMessage(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedAsset) {
      setErrorMessage("알림을 설정할 종목을 선택해 주세요.");
      return;
    }

    if (isMaxReached) {
      setErrorMessage(
        `목표가 알림은 최대 ${MAX_PRICE_ALERTS}개까지 등록할 수 있습니다.`,
      );
      return;
    }

    const parsedBig = parseTargetPriceInput(targetPriceInput);
    if (!parsedBig || parsedBig.lte(0)) {
      setErrorMessage("0보다 큰 유효한 목표가를 입력해 주세요.");
      priceInputRef.current?.focus();
      return;
    }

    const numericTarget = parsedBig.toNumber();
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setErrorMessage("0보다 큰 유효한 목표가를 입력해 주세요.");
      priceInputRef.current?.focus();
      return;
    }

    const result = addAlert({
      symbol: selectedAsset.symbol,
      code: effectiveCode,
      name: effectiveName,
      assetClass: effectiveAssetClass,
      currency: effectiveCurrency,
      condition,
      targetPrice: numericTarget,
      memo: memo.trim().length > 0 ? memo.trim() : undefined,
    });

    if (!result.ok) {
      if (result.reason === "MAX_REACHED") {
        setErrorMessage(
          `목표가 알림은 최대 ${MAX_PRICE_ALERTS}개까지 등록할 수 있습니다.`,
        );
      } else if (result.reason === "INVALID_PRICE") {
        setErrorMessage("0보다 큰 유효한 목표가를 입력해 주세요.");
      } else {
        setErrorMessage("유효한 종목 정보가 필요합니다.");
      }
      return;
    }

    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {isPickerVisible ? (
          <div className="space-y-2.5">
            <label
              htmlFor="alert-asset-search-input"
              className="block text-xs font-medium text-terminal-secondary"
            >
              종목 선택
            </label>
            <div className="flex items-center gap-2 rounded border border-terminal-border bg-terminal-surface px-2.5 py-2 focus-within:border-accent/70 focus-within:ring-1 focus-within:ring-accent/40">
              <Search
                className="h-3.5 w-3.5 shrink-0 text-terminal-secondary"
                aria-hidden="true"
              />
              <input
                id="alert-asset-search-input"
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="종목명 또는 티커 검색 (예: BTC, NVDA, 삼성전자)"
                maxLength={50}
                className="w-full bg-transparent text-xs text-terminal-primary placeholder:text-terminal-secondary/75 focus:outline-none"
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="검색어 지우기"
                  className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-terminal-secondary hover:bg-terminal-elevated hover:text-terminal-primary"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="max-h-56 overflow-y-auto rounded border border-terminal-border bg-terminal-bg/60 py-1">
              {isSearchMode ? (
                isSearchLoading ? (
                  <div className="space-y-1.5 p-2">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <Skeleton key={idx} className="h-9 w-full rounded" />
                    ))}
                  </div>
                ) : isSearchError ? (
                  <p className="px-3 py-6 text-center text-xs text-terminal-secondary">
                    검색 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-terminal-secondary">
                    일치하는 종목이 없습니다.
                  </p>
                ) : (
                  searchResults.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => handleSelectAsset(item)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-terminal-elevated focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/70"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge
                          variant="default"
                          className={cn(
                            "w-10 shrink-0 justify-center font-mono text-[10px]",
                            item.assetClass === ASSET_CLASS.CRYPTO &&
                              "border-accent-border/70 bg-accent-subtle/60 text-accent",
                          )}
                        >
                          {ASSET_BADGE_LABEL[item.assetClass]}
                        </Badge>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-terminal-primary">
                            {item.name}
                          </div>
                          <div className="truncate text-[11px] text-terminal-secondary">
                            {item.englishName}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-terminal-secondary">
                        {item.code}
                      </span>
                    </button>
                  ))
                )
              ) : (
                <div>
                  <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-terminal-secondary">
                    주요 종목 빠른 선택
                  </div>
                  {quickPickItems.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => handleSelectAsset(item)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-terminal-elevated focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/70"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge
                          variant="default"
                          className={cn(
                            "w-10 shrink-0 justify-center font-mono text-[10px]",
                            item.assetClass === ASSET_CLASS.CRYPTO &&
                              "border-accent-border/70 bg-accent-subtle/60 text-accent",
                          )}
                        >
                          {ASSET_BADGE_LABEL[item.assetClass]}
                        </Badge>
                        <span className="truncate text-xs font-medium text-terminal-primary">
                          {item.name}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-terminal-secondary">
                        {item.code}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-md border border-terminal-border bg-terminal-surface px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Badge
                variant="default"
                className={cn(
                  "shrink-0 font-mono text-[10px] font-semibold",
                  effectiveAssetClass === ASSET_CLASS.CRYPTO &&
                    "border-accent-border/70 bg-accent-subtle/60 text-accent",
                )}
              >
                {ASSET_BADGE_LABEL[effectiveAssetClass]}
              </Badge>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-terminal-primary">
                  {effectiveName}
                </div>
                <div className="font-mono text-[11px] text-terminal-secondary">
                  {effectiveCode}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <div className="text-right">
                <span className="block text-[10px] text-terminal-secondary">
                  현재가
                </span>
                {isSummaryLoading && !hasValidCurrentPrice ? (
                  <Skeleton className="mt-0.5 h-4 w-20" />
                ) : (
                  <span className="font-mono text-xs font-semibold text-terminal-primary tabular-nums">
                    {hasValidCurrentPrice
                      ? formatPrice(
                          effectivePrice,
                          effectiveCurrency,
                          effectiveAssetClass,
                          { shouldShowSymbol: true },
                        )
                      : "-"}
                  </span>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedAsset(null);
                  setErrorMessage(null);
                }}
                className="h-7 px-2 text-[11px]"
              >
                변경
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-terminal-secondary">
            도달 조건
          </span>
          <div
            role="group"
            aria-label="목표가 도달 조건"
            className="grid grid-cols-2 gap-1.5 rounded border border-terminal-border bg-terminal-bg p-1"
          >
            {[ALERT_CONDITION.GTE, ALERT_CONDITION.LTE].map((value) => {
              const isSelected = condition === value;
              const isGte = value === ALERT_CONDITION.GTE;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setCondition(value);
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-[3px] border text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                    isSelected
                      ? isGte
                        ? "border-up/40 bg-up-subtle text-up"
                        : "border-down/40 bg-down-subtle text-down"
                      : "border-transparent text-terminal-secondary hover:bg-terminal-elevated hover:text-terminal-primary",
                  )}
                >
                  <span>{ALERT_CONDITION_LABEL[value]}</span>
                  <span className="font-mono">
                    ({ALERT_CONDITION_SYMBOL[value]})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="alert-target-price-input"
              className="text-xs font-medium text-terminal-secondary"
            >
              목표가 ({effectiveCurrency})
            </label>
            {diffPercent !== null ? (
              <span
                className={cn(
                  "font-mono text-[11px] font-medium tabular-nums",
                  diffPercent > 0
                    ? "text-up"
                    : diffPercent < 0
                      ? "text-down"
                      : "text-terminal-secondary",
                )}
              >
                현재가 대비 {formatChangeRate(diffPercent)}
              </span>
            ) : null}
          </div>

          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 font-mono text-xs text-terminal-secondary"
            >
              {effectiveCurrency === CURRENCY.USD ? "$" : "₩"}
            </span>
            <input
              ref={priceInputRef}
              id="alert-target-price-input"
              type="text"
              inputMode="decimal"
              value={targetPriceInput}
              onChange={(event) => {
                setTargetPriceInput(event.target.value);
                setErrorMessage(null);
              }}
              placeholder={
                hasValidCurrentPrice
                  ? `예: ${formatPrice(
                      effectivePrice,
                      effectiveCurrency,
                      effectiveAssetClass,
                      { shouldShowSymbol: false },
                    )}`
                  : "목표 가격 입력"
              }
              aria-invalid={errorMessage !== null}
              className="h-9 w-full rounded border border-terminal-border bg-terminal-surface pr-3 pl-7 font-mono text-sm font-semibold text-terminal-primary tabular-nums placeholder:font-normal placeholder:text-terminal-secondary/65 focus:border-accent/70 focus:outline-none focus:ring-1 focus:ring-accent/40"
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-0.5">
            {PRESET_PERCENTS.map((pct) => (
              <Button
                key={pct}
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasValidCurrentPrice}
                onClick={() => handleApplyPreset(pct)}
                className={cn(
                  "h-7 font-mono text-[11px] tabular-nums",
                  pct > 0
                    ? "hover:border-up/40 hover:text-up"
                    : "hover:border-down/40 hover:text-down",
                )}
              >
                {pct > 0 ? `+${pct}%` : `${pct}%`}
              </Button>
            ))}
          </div>

          {isAlreadySatisfied ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded border border-accent-border bg-accent-subtle px-2.5 py-2 text-[11px] leading-snug text-accent"
            >
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                현재가가 이미 목표 조건을 충족하고 있습니다. 등록 즉시 알림이 발생합니다.
              </span>
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="alert-memo-input"
              className="text-xs font-medium text-terminal-secondary"
            >
              메모 (선택)
            </label>
            <span className="font-mono text-[11px] text-terminal-secondary tabular-nums">
              {memo.length} / {MAX_ALERT_MEMO_LENGTH}
            </span>
          </div>
          <input
            id="alert-memo-input"
            type="text"
            value={memo}
            onChange={(event) =>
              setMemo(event.target.value.slice(0, MAX_ALERT_MEMO_LENGTH))
            }
            placeholder="예: 분할 매수 구간, 익절 검토"
            maxLength={MAX_ALERT_MEMO_LENGTH}
            className="h-9 w-full rounded border border-terminal-border bg-terminal-surface px-3 text-xs text-terminal-primary placeholder:text-terminal-secondary/65 focus:border-accent/70 focus:outline-none focus:ring-1 focus:ring-accent/40"
          />
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="rounded border border-rose-500/35 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-300"
          >
            {errorMessage}
          </p>
        ) : null}

        {isMaxReached && !errorMessage ? (
          <p
            role="alert"
            className="rounded border border-accent-border bg-accent-subtle px-2.5 py-2 text-xs text-accent"
          >
            목표가 알림 한도({MAX_PRICE_ALERTS}개)에 도달했습니다. 기존 알림을 삭제한 뒤 등록해 주세요.
          </p>
        ) : null}
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-terminal-border bg-terminal-surface px-4 py-3">
        <span className="font-mono text-[11px] text-terminal-secondary tabular-nums">
          {alertsCount} / {MAX_PRICE_ALERTS}개 사용 중
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 px-3"
          >
            취소
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isMaxReached}
            className="h-8 px-3.5"
          >
            알림 등록
          </Button>
        </div>
      </footer>
    </form>
  );
}

export function CreateAlertDialog() {
  const isCreateDialogOpen = useAlertsStore(
    (state) => state.isCreateDialogOpen,
  );
  const createDialogTarget = useAlertsStore(
    (state) => state.createDialogTarget,
  );
  const closeCreateDialog = useAlertsStore((state) => state.closeCreateDialog);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      closeCreateDialog();
    }
  };

  return (
    <Dialog.Root open={isCreateDialogOpen} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75" />
        <Dialog.Content className="fixed top-[6vh] left-1/2 z-50 flex max-h-[85vh] w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 flex-col overflow-hidden rounded-md border border-[#2c303a] bg-terminal-panel shadow-2xl shadow-black/75 focus:outline-none sm:top-[10vh]">
          <header className="flex shrink-0 items-center justify-between border-b border-terminal-border bg-terminal-surface px-4 py-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
              <div>
                <Dialog.Title className="text-sm font-semibold text-terminal-primary">
                  목표가 알림 등록
                </Dialog.Title>
                <Dialog.Description className="sr-only">
                  종목과 목표 가격, 도달 조건을 입력하여 브라우저 알림을 등록합니다.
                </Dialog.Description>
              </div>
            </div>

            <Dialog.Close asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="알림 등록 창 닫기"
                className="h-7 w-7"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </header>

          {isCreateDialogOpen ? (
            <CreateAlertForm
              key={createDialogTarget?.symbol ?? "asset-picker"}
              initialTarget={createDialogTarget}
              onClose={closeCreateDialog}
            />
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
