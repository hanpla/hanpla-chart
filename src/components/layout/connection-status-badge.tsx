"use client";

import { RotateCw } from "lucide-react";

import { cn } from "@/lib/utils";

export type ConnectionStatus =
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "OFFLINE";

export type ConnectionStatusBadgeProps = {
  status: ConnectionStatus;
  onReconnect?: () => void;
  className?: string;
};

const STATUS_META: Record<
  ConnectionStatus,
  { label: string; dotClassName: string; badgeClassName: string }
> = {
  CONNECTED: {
    label: "Live",
    dotClassName: "bg-emerald-400",
    badgeClassName:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  CONNECTING: {
    label: "Connecting",
    dotClassName: "bg-amber-400 animate-pulse",
    badgeClassName: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  RECONNECTING: {
    label: "Reconnecting",
    dotClassName: "bg-amber-400 animate-pulse",
    badgeClassName: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  OFFLINE: {
    label: "Delayed",
    dotClassName: "bg-rose-400",
    badgeClassName: "border-rose-500/30 bg-rose-500/10 text-rose-300",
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
    (status === "RECONNECTING" || status === "OFFLINE");

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium tabular-nums",
        meta.badgeClassName,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-1.5 rounded-full", meta.dotClassName)}
      />
      <span>{meta.label}</span>
      {canReconnect && onReconnect ? (
        <button
          type="button"
          onClick={onReconnect}
          aria-label="실시간 연결 재시도"
          className="ml-0.5 inline-flex items-center rounded p-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-current cursor-pointer"
        >
          <RotateCw className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}
