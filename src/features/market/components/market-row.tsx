"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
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

  const isPositive = quote.changeRate > 0;
  const isNegative = quote.changeRate < 0;
  const shouldShowKrwSubtext =
    quote.assetClass === ASSET_CLASS.US_STOCK &&
    quote.currency === CURRENCY.USD &&
    typeof usdKrwRate === "number" &&
    Number.isFinite(usdKrwRate) &&
    usdKrwRate > 0;

  return (
    <tr className="group h-[52px] border-b border-terminal-border/70 transition-colors last:border-b-0 hover:bg-terminal-elevated/50">
      <td className="w-10 px-2.5 py-2 text-center align-middle">
        <button
          type="button"
          onClick={handleToggleWatchlist}
          aria-pressed={isWatchlisted}
          aria-label={
            isWatchlisted
              ? `${quote.name} 관심종목 해제`
              : `${quote.name} 관심종목 추가`
          }
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors hover:bg-terminal-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60"
        >
          <Star
            aria-hidden="true"
            className={cn(
              "h-4 w-4 transition-colors",
              isWatchlisted
                ? "fill-amber-400 text-amber-400"
                : "text-terminal-secondary group-hover:text-terminal-primary",
            )}
          />
        </button>
      </td>

      <td className="min-w-[160px] px-3 py-2 align-middle">
        <Link
          href={`/asset/${quote.symbol}`}
          className="flex flex-col gap-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60"
        >
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium text-terminal-primary group-hover:underline">
              {quote.name}
            </span>
            <Badge
              variant="default"
              className="shrink-0 px-1 py-0.5 text-[10px]"
            >
              {ASSET_CLASS_LABEL[quote.assetClass]}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-terminal-secondary">
            <span className="font-mono">{quote.code}</span>
            <span
              className={cn(
                "rounded px-1 py-px text-[10px] leading-none",
                quote.marketSession === MARKET_SESSION.OPEN ||
                  quote.marketSession === MARKET_SESSION.ALWAYS
                  ? "bg-terminal-elevated text-terminal-secondary"
                  : quote.marketSession === MARKET_SESSION.PRE ||
                      quote.marketSession === MARKET_SESSION.POST
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-terminal-panel text-terminal-secondary",
              )}
            >
              {MARKET_SESSION_LABEL[quote.marketSession]}
            </span>
          </div>
        </Link>
      </td>

      <td
        className={cn(
          "px-3 py-2 text-right align-middle transition-colors duration-300",
          flashDirection === "up" && "bg-up-subtle",
          flashDirection === "down" && "bg-down-subtle",
        )}
      >
        <div className="text-[13px] font-semibold text-terminal-primary tabular-nums">
          {formatPrice(quote.price, quote.currency, quote.assetClass)}
        </div>
        {shouldShowKrwSubtext && usdKrwRate !== null ? (
          <div className="text-[11px] text-terminal-secondary tabular-nums">
            {formatKrwEquivalent(quote.price, usdKrwRate)}
          </div>
        ) : null}
      </td>

      <td className="px-3 py-2 text-right align-middle">
        <span
          className={cn(
            "inline-flex items-center justify-end gap-1 text-[13px] font-medium tabular-nums",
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
          <span>{formatChangeRate(quote.changeRate)}</span>
        </span>
      </td>

      <td className="px-3 py-2 text-right align-middle">
        <KimchiPremiumCell quote={quote} usdKrwRate={usdKrwRate} />
      </td>

      <td className="hidden px-3 py-2 text-right align-middle md:table-cell">
        <span className="text-xs text-terminal-secondary tabular-nums">
          {formatTurnover(quote.turnover, quote.currency)}
        </span>
      </td>
    </tr>
  );
}

export const MarketRow = memo(MarketRowInner);
