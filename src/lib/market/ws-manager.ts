"use client";

import Big from "big.js";
import { z } from "zod";

import { calculateChange, calculateChangeRate } from "../math/decimal";
import {
  TRADE_RING_BUFFER_SIZE,
  useRealtimeQuoteStore,
} from "./realtime-store";
import { REALTIME_CONNECTION_STATUS } from "./realtime-types";
import type {
  RealtimeConnectionStatus,
  RealtimeOrderbookSnapshot,
  RealtimeTradeItem,
  UpbitTickerPatch,
} from "./realtime-types";
import { ASSET_CLASS, toCanonicalSymbol } from "./schema";

const UPBIT_WS_URL = "wss://api.upbit.com/websocket/v1";
const BINANCE_WS_URLS = [
  "wss://stream.binance.com:9443/ws/!miniTicker@arr",
  "wss://data-stream.binance.vision/ws/!miniTicker@arr",
] as const;

const UPBIT_WS_TICKET = "hanpla-chart";
const FLUSH_INTERVAL_VISIBLE_MS = 150;
const FLUSH_INTERVAL_HIDDEN_MS = 2_000;
const SUBSCRIPTION_DEBOUNCE_MS = 50;
const WATCHDOG_INTERVAL_MS = 5_000;
const UPBIT_STALE_TIMEOUT_MS = 15_000;
const BINANCE_STALE_TIMEOUT_MS = 20_000;
const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const JITTER_MS = 500;

const upbitWsTickerSchema = z.object({
  type: z.literal("ticker"),
  code: z.string(),
  trade_price: z.number().finite(),
  prev_closing_price: z.number().finite(),
  signed_change_price: z.number().finite(),
  signed_change_rate: z.number().finite(),
  acc_trade_volume_24h: z.number().finite(),
  acc_trade_price_24h: z.number().finite(),
  high_price: z.number().finite(),
  low_price: z.number().finite(),
  timestamp: z.number().finite(),
});

const upbitWsOrderbookUnitSchema = z.object({
  ask_price: z.number().finite(),
  bid_price: z.number().finite(),
  ask_size: z.number().finite(),
  bid_size: z.number().finite(),
});

const upbitWsOrderbookSchema = z.object({
  type: z.literal("orderbook"),
  code: z.string(),
  total_ask_size: z.number().finite(),
  total_bid_size: z.number().finite(),
  orderbook_units: z.array(upbitWsOrderbookUnitSchema),
  timestamp: z.number().finite(),
});

const upbitWsTradeSchema = z.object({
  type: z.literal("trade"),
  code: z.string(),
  trade_price: z.number().finite(),
  trade_volume: z.number().finite(),
  ask_bid: z.enum(["ASK", "BID"]),
  timestamp: z.number().finite(),
  trade_timestamp: z.number().finite().optional(),
  sequential_id: z.number().finite(),
});

const upbitWsMessageSchema = z.discriminatedUnion("type", [
  upbitWsTickerSchema,
  upbitWsOrderbookSchema,
  upbitWsTradeSchema,
]);

const textDecoder = new TextDecoder();

const normalizeCryptoCode = (rawCode: string): string => {
  const upper = rawCode.trim().toUpperCase();
  if (upper.startsWith("CRYPTO-")) {
    return upper.slice("CRYPTO-".length);
  }
  if (upper.startsWith("KRW-")) {
    return upper.slice("KRW-".length);
  }
  return upper;
};

const extractUpbitBaseCode = (marketCode: string): string => {
  const upper = marketCode.trim().toUpperCase();
  return upper.startsWith("KRW-") ? upper.slice("KRW-".length) : upper;
};

const decodeWsPayload = async (data: unknown): Promise<string | null> => {
  try {
    if (typeof data === "string") {
      return data;
    }
    if (data instanceof Blob) {
      return await data.text();
    }
    if (data instanceof ArrayBuffer) {
      return textDecoder.decode(data);
    }
    if (ArrayBuffer.isView(data)) {
      return textDecoder.decode(data);
    }
    return null;
  } catch (error: unknown) {
    console.warn("[ws-manager] Failed to decode WebSocket payload:", error);
    return null;
  }
};

const computeBackoffDelayMs = (attempt: number): number => {
  const exponential = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** attempt);
  const jitter = Math.floor(Math.random() * JITTER_MS);
  return exponential + jitter;
};

const isBrowserOnline = (): boolean =>
  typeof navigator === "undefined" || navigator.onLine !== false;

const isDocumentHidden = (): boolean =>
  typeof document !== "undefined" && document.visibilityState === "hidden";

export class WebSocketManager {
  private readonly tickerRefCounts = new Map<string, number>();
  private readonly orderbookRefCounts = new Map<string, number>();
  private readonly tradeRefCounts = new Map<string, number>();
  private readonly pendingOrderbookPrunes = new Set<string>();
  private readonly pendingTradePrunes = new Set<string>();

  private readonly pendingUpbitTicks = new Map<string, UpbitTickerPatch>();
  private readonly pendingBinancePrices = new Map<string, number>();
  private readonly pendingOrderbooks = new Map<
    string,
    RealtimeOrderbookSnapshot
  >();
  private readonly pendingTrades = new Map<string, RealtimeTradeItem[]>();

  private upbitSocket: WebSocket | null = null;
  private binanceSocket: WebSocket | null = null;

  private isUpbitIntentionalClose = false;
  private isBinanceIntentionalClose = false;

  private upbitAttempt = 0;
  private binanceAttempt = 0;
  private binanceEndpointIndex = 0;
  private hasBinanceReceivedMessage = false;

  private upbitLastMessageAt: number | null = null;
  private upbitOpenedAt: number | null = null;
  private binanceLastMessageAt: number | null = null;
  private binanceOpenedAt: number | null = null;

  private lastUpbitSubscriptionPayload: string | null = null;

  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private currentFlushIntervalMs: number | null = null;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private upbitReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private binanceReconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private hasBoundBrowserListeners = false;

  /**
   * Subscribes to Upbit KRW & Binance USDT ticker updates for uppercase crypto codes.
   * Returns an idempotent unsubscribe callback.
   */
  subscribeTicker(codes: readonly string[]): () => void {
    const normalizedCodes = Array.from(
      new Set(codes.map(normalizeCryptoCode).filter((code) => code.length > 0)),
    );

    if (normalizedCodes.length === 0) {
      return () => undefined;
    }

    for (const code of normalizedCodes) {
      this.incrementRefCount(this.tickerRefCounts, code);
    }

    this.scheduleSync();

    let isUnsubscribed = false;
    return () => {
      if (isUnsubscribed) {
        return;
      }
      isUnsubscribed = true;
      for (const code of normalizedCodes) {
        this.decrementRefCount(this.tickerRefCounts, code);
      }
      this.scheduleSync();
    };
  }

  /**
   * Subscribes to Upbit orderbook stream for a single uppercase crypto code.
   * Returns an idempotent unsubscribe callback.
   */
  subscribeOrderbook(code: string): () => void {
    const normalizedCode = normalizeCryptoCode(code);
    if (normalizedCode.length === 0) {
      return () => undefined;
    }

    this.pendingOrderbookPrunes.delete(normalizedCode);
    this.incrementRefCount(this.orderbookRefCounts, normalizedCode);
    this.scheduleSync();

    let isUnsubscribed = false;
    return () => {
      if (isUnsubscribed) {
        return;
      }
      isUnsubscribed = true;
      this.decrementRefCount(this.orderbookRefCounts, normalizedCode);
      if (!this.orderbookRefCounts.has(normalizedCode)) {
        this.pendingOrderbookPrunes.add(normalizedCode);
      }
      this.scheduleSync();
    };
  }

  /**
   * Subscribes to Upbit realtime trade executions for a single uppercase crypto code.
   * Returns an idempotent unsubscribe callback.
   */
  subscribeTrade(code: string): () => void {
    const normalizedCode = normalizeCryptoCode(code);
    if (normalizedCode.length === 0) {
      return () => undefined;
    }

    this.pendingTradePrunes.delete(normalizedCode);
    this.incrementRefCount(this.tradeRefCounts, normalizedCode);
    this.scheduleSync();

    let isUnsubscribed = false;
    return () => {
      if (isUnsubscribed) {
        return;
      }
      isUnsubscribed = true;
      this.decrementRefCount(this.tradeRefCounts, normalizedCode);
      if (!this.tradeRefCounts.has(normalizedCode)) {
        this.pendingTradePrunes.add(normalizedCode);
      }
      this.scheduleSync();
    };
  }

  /**
   * Resets backoff counters and forces an immediate reconnect for active streams.
   */
  reconnectNow(): void {
    if (typeof window === "undefined") {
      return;
    }

    this.ensureBrowserListeners();
    this.upbitAttempt = 0;
    this.binanceAttempt = 0;
    this.clearReconnectTimers();

    if (!isBrowserOnline()) {
      this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.OFFLINE);
      return;
    }

    if (!this.hasActiveSubscriptions()) {
      this.closeAllSockets();
      this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.IDLE);
      return;
    }

    this.closeUpbitSocket();
    this.closeBinanceSocket();

    this.ensureTimersRunning();
    this.connectUpbit(true);

    if (this.tickerRefCounts.size > 0) {
      this.connectBinance();
    }
  }

  private hasActiveSubscriptions(): boolean {
    return (
      this.tickerRefCounts.size > 0 ||
      this.orderbookRefCounts.size > 0 ||
      this.tradeRefCounts.size > 0
    );
  }

  private incrementRefCount(map: Map<string, number>, key: string): void {
    map.set(key, (map.get(key) ?? 0) + 1);
  }

  private decrementRefCount(map: Map<string, number>, key: string): void {
    const current = map.get(key);
    if (current === undefined) {
      return;
    }
    if (current <= 1) {
      map.delete(key);
    } else {
      map.set(key, current - 1);
    }
  }

  private updateConnectionStatus(status: RealtimeConnectionStatus): void {
    useRealtimeQuoteStore.getState().setConnectionStatus(status);
  }

  private scheduleSync(): void {
    if (typeof window === "undefined") {
      return;
    }

    if (this.syncTimer !== null) {
      clearTimeout(this.syncTimer);
    }

    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.syncConnections();
    }, SUBSCRIPTION_DEBOUNCE_MS);
  }

  private pruneUnsubscribedStreams(): void {
    if (
      this.pendingOrderbookPrunes.size === 0 &&
      this.pendingTradePrunes.size === 0
    ) {
      return;
    }

    const store = useRealtimeQuoteStore.getState();

    for (const code of this.pendingOrderbookPrunes) {
      if (!this.orderbookRefCounts.has(code)) {
        const symbol = toCanonicalSymbol(ASSET_CLASS.CRYPTO, code);
        this.pendingOrderbooks.delete(symbol);
        store.clearOrderbook(symbol);
      }
    }
    this.pendingOrderbookPrunes.clear();

    for (const code of this.pendingTradePrunes) {
      if (!this.tradeRefCounts.has(code)) {
        const symbol = toCanonicalSymbol(ASSET_CLASS.CRYPTO, code);
        this.pendingTrades.delete(symbol);
        store.clearTrades(symbol);
      }
    }
    this.pendingTradePrunes.clear();
  }

  private syncConnections(): void {
    if (typeof window === "undefined") {
      return;
    }

    this.ensureBrowserListeners();
    this.pruneUnsubscribedStreams();

    if (!this.hasActiveSubscriptions()) {
      this.upbitAttempt = 0;
      this.binanceAttempt = 0;
      this.clearReconnectTimers();
      this.stopTimers();
      this.pendingOrderbooks.clear();
      this.pendingTrades.clear();
      this.flushPendingUpdates();
      this.closeAllSockets();
      this.lastUpbitSubscriptionPayload = null;
      this.updateConnectionStatus(
        isBrowserOnline()
          ? REALTIME_CONNECTION_STATUS.IDLE
          : REALTIME_CONNECTION_STATUS.OFFLINE,
      );
      return;
    }

    this.ensureTimersRunning();

    if (!isBrowserOnline()) {
      this.clearReconnectTimers();
      this.closeAllSockets();
      this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.OFFLINE);
      return;
    }

    const payloadString = this.buildUpbitSubscriptionPayload();
    if (!this.upbitSocket) {
      if (this.upbitReconnectTimer === null) {
        this.connectUpbit(false);
      }
    } else if (
      this.upbitSocket.readyState === WebSocket.OPEN &&
      payloadString !== this.lastUpbitSubscriptionPayload
    ) {
      this.upbitSocket.send(payloadString);
      this.lastUpbitSubscriptionPayload = payloadString;
    }

    if (this.tickerRefCounts.size > 0) {
      if (!this.binanceSocket && this.binanceReconnectTimer === null) {
        this.connectBinance();
      }
    } else if (this.binanceSocket || this.binanceReconnectTimer !== null) {
      this.clearBinanceReconnectTimer();
      this.closeBinanceSocket();
    }
  }

  private buildUpbitSubscriptionPayload(): string {
    const blocks: Array<Record<string, unknown>> = [
      { ticket: UPBIT_WS_TICKET },
    ];

    if (this.tickerRefCounts.size > 0) {
      const codes = Array.from(this.tickerRefCounts.keys())
        .sort()
        .map((code) => `KRW-${code}`);
      blocks.push({ type: "ticker", codes });
    }

    if (this.orderbookRefCounts.size > 0) {
      const codes = Array.from(this.orderbookRefCounts.keys())
        .sort()
        .map((code) => `KRW-${code}`);
      blocks.push({ type: "orderbook", codes });
    }

    if (this.tradeRefCounts.size > 0) {
      const codes = Array.from(this.tradeRefCounts.keys())
        .sort()
        .map((code) => `KRW-${code}`);
      blocks.push({ type: "trade", codes });
    }

    blocks.push({ format: "DEFAULT" });
    return JSON.stringify(blocks);
  }

  private connectUpbit(isReconnect = false): void {
    if (
      typeof window === "undefined" ||
      !isBrowserOnline() ||
      !this.hasActiveSubscriptions()
    ) {
      return;
    }

    this.clearUpbitReconnectTimer();
    this.closeUpbitSocket();

    this.isUpbitIntentionalClose = false;
    this.lastUpbitSubscriptionPayload = null;
    this.upbitOpenedAt = null;
    this.upbitLastMessageAt = null;

    this.updateConnectionStatus(
      isReconnect || this.upbitAttempt > 0
        ? REALTIME_CONNECTION_STATUS.RECONNECTING
        : REALTIME_CONNECTION_STATUS.CONNECTING,
    );

    const socket = new WebSocket(UPBIT_WS_URL);
    this.upbitSocket = socket;

    socket.onopen = () => {
      if (socket !== this.upbitSocket) {
        return;
      }

      this.upbitAttempt = 0;
      this.upbitOpenedAt = Date.now();
      this.upbitLastMessageAt = Date.now();
      this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.CONNECTED);

      if (this.hasActiveSubscriptions()) {
        const payload = this.buildUpbitSubscriptionPayload();
        socket.send(payload);
        this.lastUpbitSubscriptionPayload = payload;
      }
    };

    socket.onmessage = (event: MessageEvent<unknown>) => {
      void this.handleUpbitMessage(socket, event.data);
    };

    socket.onerror = () => {
      if (socket !== this.upbitSocket) {
        return;
      }
      console.warn("[ws-manager] Upbit WebSocket encountered an error.");
    };

    socket.onclose = () => {
      if (socket !== this.upbitSocket) {
        return;
      }

      this.upbitSocket = null;
      this.lastUpbitSubscriptionPayload = null;

      if (this.isUpbitIntentionalClose || !this.hasActiveSubscriptions()) {
        return;
      }

      if (!isBrowserOnline()) {
        this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.OFFLINE);
        return;
      }

      this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.RECONNECTING);
      this.scheduleUpbitReconnect();
    };
  }

  private async handleUpbitMessage(
    socket: WebSocket,
    rawData: unknown,
  ): Promise<void> {
    const text = await decodeWsPayload(rawData);
    if (text === null || socket !== this.upbitSocket) {
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch (error: unknown) {
      console.warn("[ws-manager] Failed to parse Upbit JSON frame:", error);
      return;
    }

    this.upbitLastMessageAt = Date.now();
    this.upbitAttempt = 0;

    if (
      typeof parsedJson === "object" &&
      parsedJson !== null &&
      "status" in parsedJson &&
      !("type" in parsedJson)
    ) {
      return;
    }

    const result = upbitWsMessageSchema.safeParse(parsedJson);
    if (!result.success) {
      return;
    }

    const msg = result.data;
    const code = extractUpbitBaseCode(msg.code);
    if (code.length === 0) {
      return;
    }

    switch (msg.type) {
      case "ticker": {
        if (!this.tickerRefCounts.has(code)) {
          break;
        }
        const change =
          calculateChange(msg.trade_price, msg.prev_closing_price) ??
          msg.signed_change_price;
        const changeRate =
          calculateChangeRate(msg.trade_price, msg.prev_closing_price) ??
          new Big(msg.signed_change_rate)
            .times(100)
            .round(2, Big.roundHalfUp)
            .toNumber();

        this.pendingUpbitTicks.set(code, {
          code,
          price: msg.trade_price,
          prevClose: msg.prev_closing_price,
          change,
          changeRate,
          volume: msg.acc_trade_volume_24h,
          turnover: msg.acc_trade_price_24h,
          high: msg.high_price,
          low: msg.low_price,
          updatedAt: msg.timestamp,
        });
        break;
      }

      case "orderbook": {
        if (!this.orderbookRefCounts.has(code)) {
          break;
        }
        const symbol = toCanonicalSymbol(ASSET_CLASS.CRYPTO, code);
        this.pendingOrderbooks.set(symbol, {
          symbol,
          totalAskSize: msg.total_ask_size,
          totalBidSize: msg.total_bid_size,
          units: msg.orderbook_units.map((unit) => ({
            askPrice: unit.ask_price,
            bidPrice: unit.bid_price,
            askSize: unit.ask_size,
            bidSize: unit.bid_size,
          })),
          updatedAt: msg.timestamp,
        });
        break;
      }

      case "trade": {
        if (!this.tradeRefCounts.has(code)) {
          break;
        }
        const symbol = toCanonicalSymbol(ASSET_CLASS.CRYPTO, code);
        const tradeItem: RealtimeTradeItem = {
          id: String(msg.sequential_id),
          symbol,
          price: msg.trade_price,
          volume: msg.trade_volume,
          side: msg.ask_bid,
          timestamp: msg.trade_timestamp ?? msg.timestamp,
        };

        const existingList = this.pendingTrades.get(symbol);
        if (existingList) {
          existingList.unshift(tradeItem);
          if (existingList.length > TRADE_RING_BUFFER_SIZE) {
            existingList.length = TRADE_RING_BUFFER_SIZE;
          }
        } else {
          this.pendingTrades.set(symbol, [tradeItem]);
        }
        break;
      }
    }
  }

  private connectBinance(): void {
    if (
      typeof window === "undefined" ||
      !isBrowserOnline() ||
      this.tickerRefCounts.size === 0
    ) {
      return;
    }

    this.clearBinanceReconnectTimer();
    this.closeBinanceSocket();

    this.isBinanceIntentionalClose = false;
    this.hasBinanceReceivedMessage = false;
    this.binanceOpenedAt = null;
    this.binanceLastMessageAt = null;

    const endpointUrl = BINANCE_WS_URLS[this.binanceEndpointIndex];
    const socket = new WebSocket(endpointUrl);
    this.binanceSocket = socket;

    socket.onopen = () => {
      if (socket !== this.binanceSocket) {
        return;
      }
      this.binanceAttempt = 0;
      this.binanceOpenedAt = Date.now();
      this.binanceLastMessageAt = Date.now();
    };

    socket.onmessage = (event: MessageEvent<unknown>) => {
      void this.handleBinanceMessage(socket, event.data);
    };

    socket.onerror = () => {
      if (socket !== this.binanceSocket) {
        return;
      }
      console.warn(
        `[ws-manager] Binance WebSocket error on ${endpointUrl}.`,
      );
    };

    socket.onclose = () => {
      if (socket !== this.binanceSocket) {
        return;
      }

      this.binanceSocket = null;

      if (this.isBinanceIntentionalClose || this.tickerRefCounts.size === 0) {
        return;
      }

      if (!isBrowserOnline()) {
        return;
      }

      if (!this.hasBinanceReceivedMessage) {
        this.binanceEndpointIndex =
          (this.binanceEndpointIndex + 1) % BINANCE_WS_URLS.length;
      }

      this.scheduleBinanceReconnect();
    };
  }

  private async handleBinanceMessage(
    socket: WebSocket,
    rawData: unknown,
  ): Promise<void> {
    const text = await decodeWsPayload(rawData);
    if (text === null || socket !== this.binanceSocket) {
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch (error: unknown) {
      console.warn("[ws-manager] Failed to parse Binance JSON frame:", error);
      return;
    }

    this.binanceLastMessageAt = Date.now();
    this.binanceAttempt = 0;
    this.hasBinanceReceivedMessage = true;

    if (!Array.isArray(parsedJson)) {
      return;
    }

    for (const item of parsedJson) {
      if (typeof item !== "object" || item === null) {
        continue;
      }

      const rawSymbol = "s" in item ? item.s : undefined;
      const rawClose = "c" in item ? item.c : undefined;
      if (typeof rawSymbol !== "string" || typeof rawClose !== "string") {
        continue;
      }

      if (!rawSymbol.endsWith("USDT") || rawSymbol.length <= 4) {
        continue;
      }

      const baseCode = rawSymbol.slice(0, -4).toUpperCase();
      if (!this.tickerRefCounts.has(baseCode)) {
        continue;
      }

      const numericPrice = Number(rawClose);
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        continue;
      }

      this.pendingBinancePrices.set(baseCode, numericPrice);
    }
  }

  private scheduleUpbitReconnect(): void {
    this.clearUpbitReconnectTimer();
    const delayMs = computeBackoffDelayMs(this.upbitAttempt);
    this.upbitAttempt += 1;

    this.upbitReconnectTimer = setTimeout(() => {
      this.upbitReconnectTimer = null;
      this.connectUpbit(true);
    }, delayMs);
  }

  private scheduleBinanceReconnect(): void {
    this.clearBinanceReconnectTimer();
    const delayMs = computeBackoffDelayMs(this.binanceAttempt);
    this.binanceAttempt += 1;

    this.binanceReconnectTimer = setTimeout(() => {
      this.binanceReconnectTimer = null;
      this.connectBinance();
    }, delayMs);
  }

  private closeUpbitSocket(): void {
    if (!this.upbitSocket) {
      return;
    }
    this.isUpbitIntentionalClose = true;
    const socket = this.upbitSocket;
    this.upbitSocket = null;
    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      socket.close();
    }
  }

  private closeBinanceSocket(): void {
    if (!this.binanceSocket) {
      return;
    }
    this.isBinanceIntentionalClose = true;
    const socket = this.binanceSocket;
    this.binanceSocket = null;
    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      socket.close();
    }
  }

  private closeAllSockets(): void {
    this.closeUpbitSocket();
    this.closeBinanceSocket();
  }

  private clearUpbitReconnectTimer(): void {
    if (this.upbitReconnectTimer !== null) {
      clearTimeout(this.upbitReconnectTimer);
      this.upbitReconnectTimer = null;
    }
  }

  private clearBinanceReconnectTimer(): void {
    if (this.binanceReconnectTimer !== null) {
      clearTimeout(this.binanceReconnectTimer);
      this.binanceReconnectTimer = null;
    }
  }

  private clearReconnectTimers(): void {
    this.clearUpbitReconnectTimer();
    this.clearBinanceReconnectTimer();
  }

  private ensureTimersRunning(): void {
    const desiredInterval = isDocumentHidden()
      ? FLUSH_INTERVAL_HIDDEN_MS
      : FLUSH_INTERVAL_VISIBLE_MS;

    if (
      this.flushTimer === null ||
      this.currentFlushIntervalMs !== desiredInterval
    ) {
      if (this.flushTimer !== null) {
        clearInterval(this.flushTimer);
      }
      this.currentFlushIntervalMs = desiredInterval;
      this.flushTimer = setInterval(() => {
        this.flushPendingUpdates();
      }, desiredInterval);
    }

    if (this.watchdogTimer === null) {
      this.watchdogTimer = setInterval(() => {
        this.runWatchdogCheck();
      }, WATCHDOG_INTERVAL_MS);
    }
  }

  private stopTimers(): void {
    if (this.flushTimer !== null) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
      this.currentFlushIntervalMs = null;
    }
    if (this.watchdogTimer !== null) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private flushPendingUpdates(): void {
    if (
      this.pendingUpbitTicks.size === 0 &&
      this.pendingBinancePrices.size === 0 &&
      this.pendingOrderbooks.size === 0 &&
      this.pendingTrades.size === 0
    ) {
      return;
    }

    const upbitTicks = new Map(this.pendingUpbitTicks);
    const binancePrices = new Map(this.pendingBinancePrices);
    const orderbooks = new Map(this.pendingOrderbooks);
    const trades = new Map(this.pendingTrades);

    this.pendingUpbitTicks.clear();
    this.pendingBinancePrices.clear();
    this.pendingOrderbooks.clear();
    this.pendingTrades.clear();

    useRealtimeQuoteStore.getState().applyBatchUpdates({
      upbitTicks,
      binancePrices,
      orderbooks,
      trades,
    });
  }

  private runWatchdogCheck(): void {
    if (!this.hasActiveSubscriptions() || !isBrowserOnline()) {
      return;
    }

    const now = Date.now();

    if (
      this.upbitSocket &&
      this.upbitSocket.readyState === WebSocket.OPEN
    ) {
      const lastUpbitActivity = this.upbitLastMessageAt ?? this.upbitOpenedAt;
      if (
        lastUpbitActivity !== null &&
        now - lastUpbitActivity > UPBIT_STALE_TIMEOUT_MS
      ) {
        console.warn(
          "[ws-manager] Upbit stream stale (>15s without packets); reconnecting.",
        );
        this.closeUpbitSocket();
        this.connectUpbit(true);
      }
    }

    if (
      this.tickerRefCounts.size > 0 &&
      this.binanceSocket &&
      this.binanceSocket.readyState === WebSocket.OPEN
    ) {
      const lastBinanceActivity =
        this.binanceLastMessageAt ?? this.binanceOpenedAt;
      if (
        lastBinanceActivity !== null &&
        now - lastBinanceActivity > BINANCE_STALE_TIMEOUT_MS
      ) {
        console.warn(
          "[ws-manager] Binance stream stale (>20s without packets); rotating endpoint.",
        );
        this.binanceEndpointIndex =
          (this.binanceEndpointIndex + 1) % BINANCE_WS_URLS.length;
        this.closeBinanceSocket();
        this.connectBinance();
      }
    }
  }

  private ensureBrowserListeners(): void {
    if (typeof window === "undefined" || this.hasBoundBrowserListeners) {
      return;
    }

    this.hasBoundBrowserListeners = true;
    window.addEventListener("online", this.handleOnline);
    window.addEventListener("offline", this.handleOffline);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (!this.hasActiveSubscriptions()) {
      return;
    }

    if (!isDocumentHidden()) {
      this.flushPendingUpdates();
    }
    this.ensureTimersRunning();
  };

  private readonly handleOnline = (): void => {
    if (!this.hasActiveSubscriptions()) {
      this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.IDLE);
      return;
    }

    this.upbitAttempt = 0;
    this.binanceAttempt = 0;
    this.clearReconnectTimers();
    this.ensureTimersRunning();
    this.connectUpbit(true);

    if (this.tickerRefCounts.size > 0) {
      this.connectBinance();
    }
  };

  private readonly handleOffline = (): void => {
    this.clearReconnectTimers();
    this.closeAllSockets();
    this.updateConnectionStatus(REALTIME_CONNECTION_STATUS.OFFLINE);
  };
}

export const marketWsManager = new WebSocketManager();
