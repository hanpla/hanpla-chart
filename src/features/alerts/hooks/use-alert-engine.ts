"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { z } from "zod";

import { playAlertBeep } from "@/lib/alerts/alert-sound";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import {
  ALERT_CONDITION,
  ALERT_CONDITION_LABEL,
  ALERT_CONDITION_SYMBOL,
  ALERT_STATUS,
} from "@/lib/alerts/schema";
import type { PriceAlert } from "@/lib/alerts/schema";
import { findStockUniverseItem } from "@/lib/market/constants";
import { resolveStockQuotesRefetchInterval } from "@/lib/market/polling";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { marketQuotesResponseSchema } from "@/lib/market/realtime-types";
import type { MarketQuotesResponse } from "@/lib/market/realtime-types";
import { ASSET_CLASS, assetSummarySchema } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import { marketWsManager } from "@/lib/market/ws-manager";
import { toBig } from "@/lib/math/decimal";
import { formatPrice } from "@/lib/math/format-price";

const ALERT_STOCK_QUOTES_QUERY_KEY = ["market", "quotes", "all"] as const;
const STOCK_POLL_STALE_TIME_MS = 25_000;

const summaryApiResponseSchema = z.object({
  summary: assetSummarySchema,
  usdKrwRate: z.number().nullable(),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

const fetchAllQuotesForAlerts = async (): Promise<MarketQuotesResponse> => {
  const response = await fetch("/api/market/quotes?assetType=all", {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(
      `Failed to poll market quotes for alerts (${response.status}).`,
    );
  }

  const rawJson: unknown = await response.json();
  const parsed = marketQuotesResponseSchema.parse(rawJson);

  useRealtimeQuoteStore.getState().hydrateSnapshot({
    quotes: parsed.quotes,
    binanceUsdtPrices: parsed.binanceUsdtPrices,
    usdKrwRate: parsed.usdKrwRate,
  });

  return parsed;
};

const fetchCustomStockQuotes = async (
  symbols: readonly string[],
): Promise<UnifiedQuote[]> => {
  const results = await Promise.allSettled(
    symbols.map(async (symbol) => {
      const response = await fetch(
        `/api/assets/${encodeURIComponent(symbol)}/summary`,
        { headers: { Accept: "application/json" } },
      );

      if (!response.ok) {
        throw new Error(
          `Failed to poll custom stock alert quote for ${symbol} (${response.status}).`,
        );
      }

      const rawJson: unknown = await response.json();
      return summaryApiResponseSchema.parse(rawJson);
    }),
  );

  const quotes: UnifiedQuote[] = [];
  let latestUsdKrwRate: number | null = null;

  for (const result of results) {
    if (result.status === "fulfilled") {
      const quote = result.value.summary.quote;
      if (Number.isFinite(quote.price) && quote.price > 0) {
        quotes.push(quote);
      }
      if (
        typeof result.value.usdKrwRate === "number" &&
        Number.isFinite(result.value.usdKrwRate) &&
        result.value.usdKrwRate > 0
      ) {
        latestUsdKrwRate = result.value.usdKrwRate;
      }
    } else {
      console.warn(
        "[alerts] Failed to poll custom stock alert quote:",
        result.reason,
      );
    }
  }

  if (quotes.length > 0) {
    useRealtimeQuoteStore.getState().hydrateSnapshot({
      quotes,
      ...(latestUsdKrwRate !== null ? { usdKrwRate: latestUsdKrwRate } : {}),
    });
  }

  return quotes;
};

const showBrowserNotification = (
  alert: PriceAlert,
  triggeredPrice: number,
  onNavigate: (href: string) => void,
): void => {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  const formattedTarget = formatPrice(
    alert.targetPrice,
    alert.currency,
    alert.assetClass,
    { shouldShowSymbol: true },
  );
  const formattedCurrent = formatPrice(
    triggeredPrice,
    alert.currency,
    alert.assetClass,
    { shouldShowSymbol: true },
  );

  const lines = [
    `${ALERT_CONDITION_SYMBOL[alert.condition]} ${formattedTarget} (${ALERT_CONDITION_LABEL[alert.condition]}) · 현재가 ${formattedCurrent}`,
  ];
  if (alert.memo) {
    lines.push(alert.memo);
  }

  try {
    const notification = new Notification(`${alert.name} 목표가 도달`, {
      body: lines.join("\n"),
      tag: alert.id,
    });

    notification.onclick = () => {
      window.focus();
      notification.close();
      onNavigate(`/asset/${encodeURIComponent(alert.symbol)}`);
    };
  } catch (error: unknown) {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification();
    // the in-app AlertToastStack always acts as the immediate fallback.
    console.warn("[alerts] Failed to display browser notification:", error);
  }
};

const evaluateAlertsAgainstQuotes = (
  quotes: Record<string, UnifiedQuote>,
  onNavigate: (href: string) => void,
): void => {
  const { alerts, isSoundMuted, markTriggered } = useAlertsStore.getState();
  if (alerts.length === 0) {
    return;
  }

  const now = Date.now();
  let shouldPlaySound = false;

  for (const alert of alerts) {
    if (alert.status !== ALERT_STATUS.ACTIVE) {
      continue;
    }

    const quote = quotes[alert.symbol];
    if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) {
      continue;
    }

    const currentBig = toBig(quote.price);
    const targetBig = toBig(alert.targetPrice);
    if (!currentBig || !targetBig || targetBig.lte(0)) {
      continue;
    }

    const isMatched =
      alert.condition === ALERT_CONDITION.GTE
        ? currentBig.gte(targetBig)
        : currentBig.lte(targetBig);

    if (!isMatched) {
      continue;
    }

    const didTransition = markTriggered(alert.id, quote.price, now);
    if (!didTransition) {
      continue;
    }

    shouldPlaySound = true;
    showBrowserNotification(alert, quote.price, onNavigate);
  }

  if (shouldPlaySound && !isSoundMuted) {
    playAlertBeep();
  }
};

export const useAlertEngine = (): void => {
  const router = useRouter();
  const navigateRef = useRef<(href: string) => void>((href) => {
    router.push(href);
  });

  useEffect(() => {
    navigateRef.current = (href: string) => {
      router.push(href);
    };
  }, [router]);

  const activeCryptoCodesKey = useAlertsStore((state) => {
    const codes = new Set<string>();
    for (const alert of state.alerts) {
      if (
        alert.status === ALERT_STATUS.ACTIVE &&
        alert.assetClass === ASSET_CLASS.CRYPTO
      ) {
        codes.add(alert.code.toUpperCase());
      }
    }
    return Array.from(codes).sort().join(",");
  });

  const hasActiveUniverseStockAlerts = useAlertsStore((state) =>
    state.alerts.some(
      (alert) =>
        alert.status === ALERT_STATUS.ACTIVE &&
        (alert.assetClass === ASSET_CLASS.US_STOCK ||
          alert.assetClass === ASSET_CLASS.KR_STOCK) &&
        findStockUniverseItem(alert.symbol) !== undefined,
    ),
  );

  const customStockSymbolsKey = useAlertsStore((state) => {
    const symbols = new Set<string>();
    for (const alert of state.alerts) {
      if (
        alert.status === ALERT_STATUS.ACTIVE &&
        (alert.assetClass === ASSET_CLASS.US_STOCK ||
          alert.assetClass === ASSET_CLASS.KR_STOCK) &&
        findStockUniverseItem(alert.symbol) === undefined
      ) {
        symbols.add(alert.symbol.toUpperCase());
      }
    }
    return Array.from(symbols).sort().join(",");
  });

  const customStockSymbols = useMemo(
    () => (customStockSymbolsKey ? customStockSymbolsKey.split(",") : []),
    [customStockSymbolsKey],
  );

  // Maintain Upbit/Binance WS ticker subscriptions for active crypto alerts across all routes.
  useEffect(() => {
    if (!activeCryptoCodesKey) {
      return undefined;
    }

    const cryptoCodes = activeCryptoCodesKey.split(",");
    return marketWsManager.subscribeTicker(cryptoCodes);
  }, [activeCryptoCodesKey]);

  // Background poll universe stock quotes across non-dashboard pages when stock alerts are active.
  useQuery({
    queryKey: ALERT_STOCK_QUOTES_QUERY_KEY,
    queryFn: fetchAllQuotesForAlerts,
    enabled: hasActiveUniverseStockAlerts,
    staleTime: STOCK_POLL_STALE_TIME_MS,
    refetchInterval: (query) =>
      resolveStockQuotesRefetchInterval(query.state.data?.quotes),
    refetchIntervalInBackground: true,
  });

  // Poll non-universe custom stock alerts individually via summary endpoint.
  useQuery({
    queryKey: ["alerts", "custom-stock-quotes", ...customStockSymbols],
    queryFn: () => fetchCustomStockQuotes(customStockSymbols),
    enabled: customStockSymbols.length > 0,
    staleTime: STOCK_POLL_STALE_TIME_MS,
    refetchInterval: (query) =>
      resolveStockQuotesRefetchInterval(query.state.data),
    refetchIntervalInBackground: true,
  });

  // Subscribe outside React render cycle so quote ticks never re-render the host.
  useEffect(() => {
    const handleNavigate = (href: string) => {
      navigateRef.current(href);
    };

    let isEvaluating = false;
    const runEvaluation = (quotes: Record<string, UnifiedQuote>) => {
      if (isEvaluating) {
        return;
      }
      isEvaluating = true;
      try {
        evaluateAlertsAgainstQuotes(quotes, handleNavigate);
      } finally {
        isEvaluating = false;
      }
    };

    runEvaluation(useRealtimeQuoteStore.getState().quotes);

    const unsubscribeQuotes = useRealtimeQuoteStore.subscribe(
      (state, prevState) => {
        if (state.quotes === prevState.quotes) {
          return;
        }
        runEvaluation(state.quotes);
      },
    );

    const unsubscribeAlerts = useAlertsStore.subscribe((state, prevState) => {
      if (state.alerts === prevState.alerts) {
        return;
      }
      runEvaluation(useRealtimeQuoteStore.getState().quotes);
    });

    return () => {
      unsubscribeQuotes();
      unsubscribeAlerts();
    };
  }, []);
};
