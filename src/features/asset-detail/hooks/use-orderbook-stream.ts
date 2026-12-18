"use client";

import { useEffect } from "react";

import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import type {
  RealtimeConnectionStatus,
  RealtimeOrderbookSnapshot,
  RealtimeTradeItem,
} from "@/lib/market/realtime-types";
import { marketWsManager } from "@/lib/market/ws-manager";

const EMPTY_TRADES: readonly RealtimeTradeItem[] = [];

export type OrderbookStreamResult = {
  orderbook: RealtimeOrderbookSnapshot | undefined;
  trades: readonly RealtimeTradeItem[];
  connectionStatus: RealtimeConnectionStatus;
};

/**
 * Subscribes to Upbit realtime orderbook and trade streams for crypto assets
 * using fine-grained symbol-level Zustand selectors.
 */
export const useOrderbookStream = (
  symbol: string,
  code: string,
  isCrypto: boolean,
): OrderbookStreamResult => {
  const orderbook = useRealtimeQuoteStore((state) =>
    isCrypto ? state.orderbooks[symbol] : undefined,
  );
  const trades = useRealtimeQuoteStore((state) =>
    isCrypto ? (state.trades[symbol] ?? EMPTY_TRADES) : EMPTY_TRADES,
  );
  const connectionStatus = useRealtimeQuoteStore(
    (state) => state.connectionStatus,
  );

  useEffect(() => {
    if (!isCrypto || code.length === 0) {
      return undefined;
    }

    const unsubscribeOrderbook = marketWsManager.subscribeOrderbook(code);
    const unsubscribeTrade = marketWsManager.subscribeTrade(code);

    return () => {
      unsubscribeOrderbook();
      unsubscribeTrade();
    };
  }, [code, isCrypto]);

  return {
    orderbook,
    trades,
    connectionStatus,
  };
};
