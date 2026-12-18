"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { useState } from "react";

import { REALTIME_CONNECTION_STATUS } from "@/lib/market/realtime-types";
import { ASSET_CLASS } from "@/lib/market/schema";
import type { AssetClass, Currency } from "@/lib/market/schema";
import { cn } from "@/lib/utils";

import { useOrderbookStream } from "../hooks/use-orderbook-stream";
import { OrderbookPanel } from "./orderbook-panel";
import { TradeFeed } from "./trade-feed";

export type CryptoDesktopTab = "orderbook" | "trades";
export type CryptoMobileTab = "chart" | "orderbook" | "trades";

export type CryptoSidePanelProps = {
  symbol: string;
  code: string;
  currency: Currency;
  assetClass: AssetClass;
  mobileTab?: CryptoMobileTab;
  className?: string;
};

export function CryptoSidePanel({
  symbol,
  code,
  currency,
  assetClass,
  mobileTab = "orderbook",
  className,
}: CryptoSidePanelProps) {
  const [desktopTab, setDesktopTab] = useState<CryptoDesktopTab>("orderbook");
  const isCrypto = assetClass === ASSET_CLASS.CRYPTO;

  const { orderbook, trades, connectionStatus } = useOrderbookStream(
    symbol,
    code,
    isCrypto,
  );

  const handleDesktopTabChange = (value: string) => {
    if (value === "orderbook" || value === "trades") {
      setDesktopTab(value);
    }
  };

  return (
    <aside
      aria-label="실시간 호가 및 체결 패널"
      className={cn(
        "overflow-hidden rounded-xl border border-terminal-border bg-terminal-panel",
        className,
      )}
    >
      {/* Desktop: Radix Tabs switching between Orderbook and Trade Feed */}
      <Tabs.Root
        value={desktopTab}
        onValueChange={handleDesktopTabChange}
        className="hidden lg:flex lg:flex-col"
      >
        <div className="flex items-center justify-between border-b border-terminal-border px-3 py-2">
          <Tabs.List
            aria-label="암호화폐 실시간 정보 탭"
            className="inline-flex items-center gap-1 rounded-md bg-terminal-bg/70 p-0.5"
          >
            <Tabs.Trigger
              value="orderbook"
              className={cn(
                "cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60",
                "text-terminal-secondary hover:text-terminal-primary",
                "data-[state=active]:bg-terminal-elevated data-[state=active]:text-terminal-primary",
              )}
            >
              호가창
            </Tabs.Trigger>
            <Tabs.Trigger
              value="trades"
              className={cn(
                "cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terminal-secondary/60",
                "text-terminal-secondary hover:text-terminal-primary",
                "data-[state=active]:bg-terminal-elevated data-[state=active]:text-terminal-primary",
              )}
            >
              실시간 체결
            </Tabs.Trigger>
          </Tabs.List>

          <span className="flex items-center gap-1.5 text-[11px] text-terminal-secondary">
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                connectionStatus === REALTIME_CONNECTION_STATUS.CONNECTED
                  ? "bg-emerald-400"
                  : connectionStatus === REALTIME_CONNECTION_STATUS.OFFLINE
                    ? "bg-rose-400"
                    : "bg-amber-400",
              )}
            />
            <span>
              {connectionStatus === REALTIME_CONNECTION_STATUS.OFFLINE
                ? "오프라인"
                : connectionStatus === REALTIME_CONNECTION_STATUS.RECONNECTING
                  ? "재연결 중"
                  : "실시간 WS"}
            </span>
          </span>
        </div>

        <Tabs.Content value="orderbook" className="focus-visible:outline-none">
          <OrderbookPanel
            orderbook={orderbook}
            currency={currency}
            assetClass={assetClass}
            connectionStatus={connectionStatus}
          />
        </Tabs.Content>

        <Tabs.Content value="trades" className="focus-visible:outline-none">
          <TradeFeed
            trades={trades}
            currency={currency}
            assetClass={assetClass}
            connectionStatus={connectionStatus}
          />
        </Tabs.Content>
      </Tabs.Root>

      {/* Mobile: Direct view controlled by AssetDetailView mobile tab bar */}
      <div className="lg:hidden">
        {mobileTab === "trades" ? (
          <TradeFeed
            trades={trades}
            currency={currency}
            assetClass={assetClass}
            connectionStatus={connectionStatus}
          />
        ) : (
          <OrderbookPanel
            orderbook={orderbook}
            currency={currency}
            assetClass={assetClass}
            connectionStatus={connectionStatus}
          />
        )}
      </div>
    </aside>
  );
}
