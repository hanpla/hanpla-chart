"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { LayoutGrid, X } from "lucide-react";
import type { ReactNode } from "react";

export type MarketHeatmapModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toolbar: ReactNode;
  statusBar?: ReactNode;
  children: ReactNode;
};

export function MarketHeatmapModal({
  open,
  onOpenChange,
  toolbar,
  statusBar,
  children,
}: MarketHeatmapModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex h-[min(86dvh,820px)] w-[min(96vw,1440px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-md border border-[#2c303a] bg-terminal-panel shadow-2xl shadow-black/80 focus:outline-none">
          <Dialog.Description className="sr-only">
            자산군별 실시간 시세 등락률과 비중을 트리맵 히트맵으로 확대 조회합니다.
            타일을 클릭하면 해당 종목의 상세 차트 페이지로 이동합니다.
          </Dialog.Description>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-terminal-border bg-terminal-surface px-3.5 py-2.5 sm:px-4">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <LayoutGrid
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-accent"
                />
                <Dialog.Title className="text-sm font-semibold tracking-tight text-terminal-primary">
                  마켓 히트맵
                </Dialog.Title>
              </div>
              {toolbar}
            </div>

            <div className="flex items-center gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="히트맵 확대 보기 닫기"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-terminal-border bg-terminal-bg px-2 text-[11px] font-medium text-terminal-secondary transition-colors duration-150 ease-out hover:bg-terminal-elevated hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
                >
                  <span className="hidden font-mono text-[10px] sm:inline">
                    ESC
                  </span>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {statusBar ? (
            <div className="shrink-0 border-b border-terminal-border-subtle bg-terminal-panel px-3.5 py-2 sm:px-4">
              {statusBar}
            </div>
          ) : null}

          <div className="flex min-h-0 flex-1 flex-col bg-terminal-bg p-1.5 sm:p-2">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
