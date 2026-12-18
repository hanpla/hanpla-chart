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
      className={cn("bg-terminal-panel", className)}
    >
      {/* Desktop: Radix Tabs switching between Orderbook and Trade Feed */}
      <Tabs.Root
        value={desktopTab}
        onValueChange={handleDesktopTabChange}
        className="hidden lg:flex lg:flex-col"
      >
        <div className="flex h-[41px] items-stretch justify-between border-b border-terminal-border bg-terminal-surface px-3">
          <Tabs.List
            aria-label="암호화폐 실시간 정보 탭"
            className="flex h-full items-stretch gap-4"
          >
            <Tabs.Trigger
              value="orderbook"
              className={cn(
                "relative inline-flex cursor-pointer items-center text-xs font-medium text-terminal-secondary transition-colors duration-150 hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                "data-[state=active]:text-terminal-primary data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:bottom-0 data-[state=active]:after:h-[2px] data-[state=active]:after:bg-accent",
              )}
            >
              호가창
            </Tabs.Trigger>
            <Tabs.Trigger
              value="trades"
              className={cn(
                "relative inline-flex cursor-pointer items-center text-xs font-medium text-terminal-secondary transition-colors duration-150 hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                "data-[state=active]:text-terminal-primary data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:bottom-0 data-[state=active]:after:h-[2px] data-[state=active]:after:bg-accent",
              )}
            >
              실시간 체결
            </Tabs.Trigger>
          </Tabs.List>

          <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-tight text-terminal-secondary">
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                connectionStatus === REALTIME_CONNECTION_STATUS.CONNECTED
                  ? "bg-emerald-400"
                  : connectionStatus === REALTIME_CONNECTION_STATUS.OFFLINE
                    ? "bg-rose-400"
                    : "bg-accent",
              )}
            />
            <span>
              {connectionStatus === REALTIME_CONNECTION_STATUS.OFFLINE
                ? "OFFLINE"
                : connectionStatus === REALTIME_CONNECTION_STATUS.RECONNECTING
                  ? "RETRY"
                  : "LIVE WS"}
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
