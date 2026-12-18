"use client";

import { AlertTriangle, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type StaleBannerProps = {
  message?: string;
  updatedAt?: number | null;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
};

const TIME_FORMATTER = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function StaleBanner({
  message = "일부 시세 데이터 갱신이 지연되어 직전 캐시 값을 표시하고 있습니다.",
  updatedAt,
  onRetry,
  isRetrying = false,
  className,
}: StaleBannerProps) {
  const formattedTime =
    typeof updatedAt === "number" && Number.isFinite(updatedAt)
      ? TIME_FORMATTER.format(new Date(updatedAt))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2 text-amber-200">
        <AlertTriangle
          className="h-3.5 w-3.5 shrink-0 text-amber-400"
          aria-hidden="true"
        />
        <span className="truncate">{message}</span>
        {formattedTime ? (
          <span className="shrink-0 text-[11px] text-amber-300/90 tabular-nums">
            (마지막 갱신 {formattedTime})
          </span>
        ) : null}
      </div>

      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={isRetrying}
          className="h-7 shrink-0 border-amber-500/40 bg-terminal-panel/80 px-2.5 text-[11px] text-amber-200 hover:bg-terminal-elevated hover:text-amber-100"
        >
          <RotateCw
            className={cn("h-3 w-3", isRetrying && "animate-spin")}
            aria-hidden="true"
          />
          <span>재시도</span>
        </Button>
      ) : null}
    </div>
  );
}
