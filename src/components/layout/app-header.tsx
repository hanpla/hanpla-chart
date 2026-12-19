"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";

import { GlobalSearchDialog } from "@/components/common/global-search-dialog";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useKeyboardShortcut } from "@/hooks/use-keyboard-shortcut";
import type { KeyboardShortcutConfig } from "@/hooks/use-keyboard-shortcut";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { marketWsManager } from "@/lib/market/ws-manager";
import { COLOR_SCHEME } from "@/lib/preferences/schema";
import { useColorSchemeStore } from "@/lib/preferences/color-scheme-store";
import { cn } from "@/lib/utils";

import { ConnectionStatusBadge } from "./connection-status-badge";

function LiveConnectionStatusBadge() {
  const connectionStatus = useRealtimeQuoteStore(
    (state) => state.connectionStatus,
  );

  const handleReconnect = () => {
    marketWsManager.reconnectNow();
  };

  return (
    <ConnectionStatusBadge
      status={connectionStatus}
      onReconnect={handleReconnect}
    />
  );
}

export type AppHeaderProps = {
  onOpenSearch?: () => void;
  alertSlot?: ReactNode;
  connectionSlot?: ReactNode;
};

const NAV_ITEMS = [
  { href: "/", label: "대시보드" },
  { href: "/compare", label: "수익률 비교" },
] as const;

const SEARCH_SHORTCUTS: readonly KeyboardShortcutConfig[] = [
  {
    key: "k",
    isCtrlOrMeta: true,
    isAlt: false,
    shouldIgnoreInputs: false,
    shouldPreventDefault: true,
  },
  {
    key: "/",
    isCtrlOrMeta: false,
    isAlt: false,
    isShift: false,
    shouldIgnoreInputs: true,
    shouldPreventDefault: true,
  },
];

export function AppHeader({
  onOpenSearch,
  alertSlot,
  connectionSlot,
}: AppHeaderProps) {
  const pathname = usePathname();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const colorScheme = useColorSchemeStore((state) => state.colorScheme);
  const toggleColorScheme = useColorSchemeStore(
    (state) => state.toggleColorScheme,
  );

  const handleOpenSearch = () => {
    setIsSearchOpen(true);
    onOpenSearch?.();
  };

  useKeyboardShortcut(SEARCH_SHORTCUTS, (event) => {
    if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) {
      setIsSearchOpen((prev) => {
        const next = !prev;
        if (next) {
          onOpenSearch?.();
        }
        return next;
      });
      return;
    }

    if (!isSearchOpen) {
      handleOpenSearch();
    }
  });

  const isKrScheme = colorScheme === COLOR_SCHEME.KR;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-terminal-border bg-terminal-bg/95">
        <div className="mx-auto flex h-12 max-w-[1600px] items-center justify-between gap-1 px-2 sm:gap-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-1 sm:gap-3 lg:gap-6">
            <Link
              href="/"
              aria-label="Hanpla Chart 홈"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap transition-opacity duration-150 ease-out hover:opacity-90"
            >
              <svg
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                className="h-4 w-4 shrink-0"
              >
                <rect x="2" y="7" width="3" height="7" rx="0.5" fill="#636978" />
                <rect x="6.5" y="4" width="3" height="10" rx="0.5" fill="#F3F4F6" />
                <rect x="11" y="2" width="3" height="12" rx="0.5" fill="#E5A93C" />
              </svg>
              <span className="hidden items-baseline gap-1.5 sm:inline-flex">
                <span className="text-[13px] font-semibold tracking-[0.08em] text-terminal-primary">
                  HANPLA
                </span>
                <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-terminal-secondary">
                  CHART
                </span>
              </span>
            </Link>

            <nav aria-label="주 메뉴" className="flex h-12 items-stretch gap-0.5 sm:gap-2 lg:gap-3">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "relative inline-flex shrink-0 items-center whitespace-nowrap px-1 text-[11px] font-medium transition-colors duration-150 sm:px-2.5 sm:text-xs",
                      isActive
                        ? "text-terminal-primary after:absolute after:inset-x-1 after:bottom-0 after:h-[2px] after:bg-accent"
                        : "text-terminal-secondary hover:text-terminal-primary",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenSearch}
              aria-label="종목 검색 열기"
              className="h-8 w-8 shrink-0 justify-center rounded border-terminal-border bg-terminal-surface px-0 text-terminal-secondary transition-colors duration-150 ease-out hover:border-[#2e323d] hover:bg-terminal-panel hover:text-terminal-primary md:w-40 md:justify-between md:px-2.5 lg:w-56"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden truncate text-xs md:inline">
                  종목 검색...
                </span>
              </span>
              <kbd className="hidden rounded-[3px] border border-terminal-border bg-terminal-bg px-1.5 py-0.5 font-mono text-[10px] text-terminal-secondary lg:inline-block">
                / · ⌘K
              </kbd>
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleColorScheme}
                  aria-label={`등락 색상 테마 전환 (현재: ${isKrScheme ? "한국형" : "글로벌형"})`}
                  className="h-8 shrink-0 gap-1 whitespace-nowrap rounded border-terminal-border bg-terminal-surface px-1.5 font-mono text-[11px] transition-colors duration-150 ease-out hover:border-[#2e323d] hover:bg-terminal-panel sm:gap-1.5 sm:px-2.5"
                >
                  <span className="font-semibold text-terminal-primary">
                    {isKrScheme ? "KR" : "GLB"}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex items-center gap-0.5 text-[10px] leading-none"
                  >
                    <span className="text-up">▲</span>
                    <span className="text-down">▼</span>
                  </span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-medium">
                  {isKrScheme
                    ? "한국형 색상 (상승 빨강 / 하락 파랑)"
                    : "글로벌형 색상 (상승 초록 / 하락 빨강)"}
                </p>
                <p className="mt-0.5 text-[11px] text-terminal-secondary">
                  클릭하여 등락 색상 컨벤션 전환
                </p>
              </TooltipContent>
            </Tooltip>

            {alertSlot}

            {connectionSlot ?? <LiveConnectionStatusBadge />}
          </div>
        </div>
      </header>

      <GlobalSearchDialog
        open={isSearchOpen}
        onOpenChange={setIsSearchOpen}
      />
    </>
  );
}
