"use client";

import { RotateCw } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";

import { useMacroSnapshot } from "../hooks/use-macro-snapshot";
import { MacroTickerItem } from "./macro-ticker-item";

const SKELETON_WIDTH_CLASSES = [
  "w-28",
  "w-32",
  "w-32",
  "w-28",
  "w-24",
  "w-32",
] as const;

export function MacroTickerBar() {
  const { data, isLoading, isError, isFetching, refetch } = useMacroSnapshot();

  const handleRetry = () => {
    void refetch();
  };

  return (
    <div
      role="region"
      aria-label="주요 매크로 지표"
      className="h-8 border-b border-terminal-border bg-terminal-surface"
    >
      <div className="mx-auto flex h-full max-w-[1600px] items-center px-3 sm:px-5">
        {isLoading ? (
          <div
            aria-label="매크로 지표 로딩 중"
            className="flex h-full w-full items-center justify-between gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {SKELETON_WIDTH_CLASSES.map((widthClass, index) => (
              <Skeleton
                key={index}
                className={`h-4 shrink-0 ${widthClass}`}
              />
            ))}
          </div>
        ) : isError && !data ? (
          <div className="flex h-full w-full items-center justify-between gap-3 text-xs">
            <span className="truncate text-terminal-secondary">
              매크로 지표를 일시적으로 불러오지 못했습니다.
            </span>
            <button
              type="button"
              onClick={handleRetry}
              disabled={isFetching}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-terminal-border bg-terminal-panel px-2 py-0.5 text-[11px] font-medium text-terminal-primary transition-colors duration-150 ease-out hover:bg-terminal-elevated focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 disabled:opacity-50"
            >
              <RotateCw
                className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>재시도</span>
            </button>
          </div>
        ) : data ? (
          <div className="flex h-full w-full items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ul className="flex h-full min-w-max items-center divide-x divide-terminal-border-subtle lg:w-full lg:justify-between">
              {data.indicators.map((indicator) => (
                <li
                  key={indicator.id}
                  className="flex h-full shrink-0 items-center px-3.5 first:pl-0 last:pr-0 lg:flex-1 lg:justify-center lg:first:justify-start lg:last:justify-end"
                >
                  <MacroTickerItem indicator={indicator} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
