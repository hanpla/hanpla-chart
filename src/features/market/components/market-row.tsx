"use client";

import { Bell, BellRing, Star } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";

import { useAlertsStore } from "@/lib/alerts/alerts-store";
import { ALERT_STATUS } from "@/lib/alerts/schema";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { ASSET_CLASS, CURRENCY, MARKET_SESSION } from "@/lib/market/schema";
import {
  formatChangeRate,
  formatKrwEquivalent,
  formatPrice,
  formatTurnover,
} from "@/lib/math/format-price";
import { useWatchlistStore } from "@/lib/preferences/watchlist-store";
import { cn } from "@/lib/utils";

import { ASSET_CLASS_LABEL, MARKET_SESSION_LABEL } from "../constants";
import { KimchiPremiumCell } from "./kimchi-premium-cell";

export type MarketRowProps = {
  symbol: string;
};

type FlashDirection = "up" | "down" | null;

const TICK_FLASH_DURATION_MS = 300;

function MarketRowInner({ symbol }: MarketRowProps) {
  const quote = useRealtimeQuoteStore((state) => state.quotes[symbol]);
  const usdKrwRate = useRealtimeQuoteStore((state) => state.usdKrwRate);
  const isWatchlisted = useWatchlistStore((state) =>
    state.symbols.includes(symbol),
  );
  const hasActiveAlert = useAlertsStore((state) =>
    state.alerts.some(
      (alert) => alert.symbol === symbol && alert.status === ALERT_STATUS.ACTIVE,
    ),
  );

  const [flashDirection, setFlashDirection] = useState<FlashDirection>(null);
  const prevPriceRef = useRef<{ symbol: string; price: number } | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentPrice = quote?.price;

  useEffect(() => {
    if (currentPrice === undefined) {
      prevPriceRef.current = null;
      return;
    }

    const previous = prevPriceRef.current;
    prevPriceRef.current = { symbol, price: currentPrice };

    if (
      previous === null ||
      previous.symbol !== symbol ||
      previous.price === currentPrice
    ) {
      return;
    }

    const nextDirection: FlashDirection =
      currentPrice > previous.price ? "up" : "down";

    if (flashTimerRef.current !== null) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }

    const startTimer = setTimeout(() => {
      setFlashDirection(nextDirection);
      flashTimerRef.current = setTimeout(() => {
        setFlashDirection(null);
        flashTimerRef.current = null;
      }, TICK_FLASH_DURATION_MS);
    }, 0);

    return () => {
      clearTimeout(startTimer);
      if (flashTimerRef.current !== null) {
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, [currentPrice, symbol]);

  if (!quote) {
    return null;
  }

  const handleToggleWatchlist = () => {
    useWatchlistStore.getState().toggleSymbol(symbol);
  };

  const handleOpenAlertDialog = () => {
    useAlertsStore.getState().openCreateDialog({
      symbol,
      code: quote.code,
      name: quote.name,
      assetClass: quote.assetClass,
      currency: quote.currency,
      currentPrice: quote.price,
    });
  };

  const isPositive = quote.changeRate > 0;
  const isNegative = quote.changeRate < 0;
  const shouldShowKrwSubtext =
    quote.assetClass === ASSET_CLASS.US_STOCK &&
    quote.currency === CURRENCY.USD &&
    typeof usdKrwRate === "number" &&
    Number.isFinite(usdKrwRate) &&
    usdKrwRate > 0;

  return (
    <tr className="group h-[52px] border-b border-terminal-border-subtle transition-colors duration-150 last:border-b-0 hover:bg-terminal-elevated/55">
      <td className="pl-2 pr-1 py-2 text-center align-middle sm:px-2.5">
        <button
          type="button"
          onClick={handleToggleWatchlist}
          aria-pressed={isWatchlisted}
          aria-label={
            isWatchlisted
              ? `${quote.name} 관심종목 해제`
              : `${quote.name} 관심종목 추가`
          }
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors duration-150 hover:bg-terminal-elevated focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
        >
          <Star
            aria-hidden="true"
            className={cn(
              "h-4 w-4 transition-colors duration-150",
              isWatchlisted
                ? "fill-accent text-accent"
                : "text-terminal-muted group-hover:text-terminal-secondary",
            )}
          />
        </button>
      </td>

      <td className="px-1.5 py-2 align-middle sm:px-3">
        <Link
          href={`/asset/${quote.symbol}`}
          className="flex min-w-0 flex-col gap-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
        >
          <span className="truncate text-[13px] font-medium tracking-[-0.01em] text-terminal-primary transition-colors group-hover:text-white">
            {quote.name}
          </span>
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden font-mono text-[11px] whitespace-nowrap text-terminal-secondary">
            <span className="truncate">{quote.code}</span>
            <span
              aria-hidden="true"
              className="shrink-0 text-terminal-border"
            >
              ·
            </span>
            <span
              className={cn(
                "shrink-0 text-[10px] tracking-wider",
                quote.assetClass === ASSET_CLASS.CRYPTO
                  ? "text-accent/90"
                  : "text-terminal-secondary",
              )}
            >
              {ASSET_CLASS_LABEL[quote.assetClass]}
            </span>
            <span
              aria-hidden="true"
              className="shrink-0 text-terminal-border"
            >
              ·
            </span>
            <span
              className={cn(
                "shrink-0 text-[10px]",
                quote.marketSession === MARKET_SESSION.PRE ||
                  quote.marketSession === MARKET_SESSION.POST
                  ? "text-accent"
                  : "text-terminal-secondary",
              )}
            >
              {MARKET_SESSION_LABEL[quote.marketSession]}
            </span>
          </div>
        </Link>
      </td>

      <td
        className={cn(
          "px-1.5 py-2 text-right align-middle whitespace-nowrap transition-colors duration-300 sm:px-3",
          flashDirection === "up" && "bg-up-subtle",
          flashDirection === "down" && "bg-down-subtle",
        )}
      >
        <div className="font-mono text-xs leading-snug font-semibold tracking-tight text-terminal-primary tabular-nums sm:text-[13px]">
          {formatPrice(quote.price, quote.currency, quote.assetClass)}
        </div>
        {shouldShowKrwSubtext && usdKrwRate !== null ? (
          <div className="font-mono text-[10px] leading-tight text-terminal-secondary tabular-nums">
            {formatKrwEquivalent(quote.price, usdKrwRate)}
          </div>
        ) : null}
      </td>

      <td className="pl-1 pr-2.5 py-2 text-right align-middle whitespace-nowrap sm:px-3">
        <span
          className={cn(
            "inline-flex items-center justify-end gap-0.5 font-mono text-xs font-medium tabular-nums sm:gap-1 sm:text-[13px]",
            isPositive
              ? "text-up"
              : isNegative
                ? "text-down"
                : "text-terminal-secondary",
          )}
        >
          {isPositive || isNegative ? (
            <span aria-hidden="true" className="text-[8px]">
              {isPositive ? "▲" : "▼"}
            </span>
          ) : null}
          <span>{formatChangeRate(quote.changeRate)}</span>
        </span>
      </td>

      <td className="hidden px-3 py-2 text-right align-middle whitespace-nowrap sm:table-cell">
        <KimchiPremiumCell quote={quote} usdKrwRate={usdKrwRate} />
      </td>

      <td className="hidden px-3 py-2 text-right align-middle whitespace-nowrap md:table-cell">
        <span className="font-mono text-xs text-terminal-secondary tabular-nums">
          {formatTurnover(quote.turnover, quote.currency)}
        </span>
      </td>

      <td className="hidden px-2 py-2 text-center align-middle sm:table-cell">
        <button
          type="button"
          onClick={handleOpenAlertDialog}
          aria-label={
            hasActiveAlert
              ? `${quote.name} 목표가 알림 추가 (활성 알림 설정됨)`
              : `${quote.name} 목표가 알림 설정`
          }
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors duration-150 hover:bg-terminal-elevated focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
        >
          {hasActiveAlert ? (
            <BellRing
              aria-hidden="true"
              className="h-4 w-4 text-accent transition-colors duration-150"
            />
          ) : (
            <Bell
              aria-hidden="true"
              className="h-4 w-4 text-terminal-muted transition-colors duration-150 group-hover:text-terminal-secondary"
            />
          )}
        </button>
      </td>
    </tr>
  );
}

export const MarketRow = memo(MarketRowInner);
