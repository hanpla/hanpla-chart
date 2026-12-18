"use client";

import { RotateCw } from "lucide-react";

import { REALTIME_CONNECTION_STATUS } from "@/lib/market/realtime-types";
import type { RealtimeConnectionStatus } from "@/lib/market/realtime-types";
import { cn } from "@/lib/utils";

export type ConnectionStatus = RealtimeConnectionStatus;

export type ConnectionStatusBadgeProps = {
  status: RealtimeConnectionStatus;
  onReconnect?: () => void;
  className?: string;
};

const STATUS_META: Record<
  RealtimeConnectionStatus,
  {
    label: string;
    mobileLabel?: string;
    dotClassName: string;
    badgeClassName: string;
  }
> = {
  [REALTIME_CONNECTION_STATUS.IDLE]: {
    label: "Snapshot",
    dotClassName: "bg-terminal-muted",
    badgeClassName:
      "border-terminal-border bg-terminal-surface text-terminal-secondary",
  },
  [REALTIME_CONNECTION_STATUS.CONNECTED]: {
    label: "Live",
    dotClassName: "bg-emerald-400",
    badgeClassName:
      "border-terminal-border bg-terminal-surface text-terminal-primary",
  },
  [REALTIME_CONNECTION_STATUS.CONNECTING]: {
    label: "Connecting",
    mobileLabel: "Sync",
    dotClassName: "bg-accent animate-pulse",
    badgeClassName: "border-accent-border bg-accent-subtle text-accent",
  },
  [REALTIME_CONNECTION_STATUS.RECONNECTING]: {
    label: "Reconnecting",
    mobileLabel: "Retry",
    dotClassName: "bg-accent animate-pulse",
    badgeClassName: "border-accent-border bg-accent-subtle text-accent",
  },
  [REALTIME_CONNECTION_STATUS.OFFLINE]: {
    label: "Delayed",
    dotClassName: "bg-rose-400",
    badgeClassName: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  },
};

export function ConnectionStatusBadge({
  status,
  onReconnect,
  className,
}: ConnectionStatusBadgeProps) {
  const meta = STATUS_META[status];
  const canReconnect =
    Boolean(onReconnect) &&
    (status === REALTIME_CONNECTION_STATUS.RECONNECTING ||
      status === REALTIME_CONNECTION_STATUS.OFFLINE);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 font-mono text-[11px] font-medium tabular-nums transition-colors duration-150 sm:gap-1.5 sm:px-2",
        meta.badgeClassName,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-1.5 rounded-full", meta.dotClassName)}
      />
      {meta.mobileLabel ? (
        <>
          <span className="sm:hidden">{meta.mobileLabel}</span>
          <span className="hidden sm:inline">{meta.label}</span>
        </>
      ) : (
        <span>{meta.label}</span>
      )}
      {canReconnect && onReconnect ? (
        <button
          type="button"
          onClick={onReconnect}
          title="실시간 연결 재시도"
          aria-label="실시간 연결 재시도"
          className="ml-0.5 inline-flex cursor-pointer items-center rounded p-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-current"
        >
          <RotateCw className="h-3 w-3" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
