"use client";

import { ArrowRight, BellRing, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import {
  ALERT_CONDITION,
  ALERT_CONDITION_LABEL,
  ALERT_CONDITION_SYMBOL,
} from "@/lib/alerts/schema";
import type { AlertToastItem } from "@/lib/alerts/schema";
import { formatPrice } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

const TOAST_AUTO_DISMISS_MS = 10_000;

const formatToastTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
};

type AlertToastCardProps = {
  toast: AlertToastItem;
  onDismiss: (id: string) => void;
};

function AlertToastCard({ toast, onDismiss }: AlertToastCardProps) {
  const remainingMsRef = useRef(TOAST_AUTO_DISMISS_MS);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoveredRef = useRef(false);
  const isFocusedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const pauseTimer = useCallback(() => {
    if (timerRef.current === null || startedAtRef.current === null) {
      return;
    }
    const elapsed = Date.now() - startedAtRef.current;
    remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    startedAtRef.current = null;
    clearTimer();
  }, [clearTimer]);

  const startTimer = useCallback(() => {
    if (
      timerRef.current !== null ||
      isHoveredRef.current ||
      isFocusedRef.current
    ) {
      return;
    }
    if (remainingMsRef.current <= 0) {
      onDismiss(toast.id);
      return;
    }
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      startedAtRef.current = null;
      onDismiss(toast.id);
    }, remainingMsRef.current);
  }, [onDismiss, toast.id]);

  useEffect(() => {
    startTimer();
    return () => {
      clearTimer();
    };
  }, [clearTimer, startTimer]);

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
    pauseTimer();
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    startTimer();
  };

  const handleFocusCapture = () => {
    isFocusedRef.current = true;
    pauseTimer();
  };

  const handleBlurCapture = () => {
    isFocusedRef.current = false;
    startTimer();
  };

  const isGte = toast.condition === ALERT_CONDITION.GTE;
  const formattedTarget = formatPrice(
    toast.targetPrice,
    toast.currency,
    toast.assetClass,
    { shouldShowSymbol: true },
  );
  const formattedTriggered = formatPrice(
    toast.triggeredPrice,
    toast.currency,
    toast.assetClass,
    { shouldShowSymbol: true },
  );

  return (
    <article
      role="status"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      className="pointer-events-auto overflow-hidden rounded-md border border-accent-border bg-terminal-panel shadow-2xl shadow-black/75"
    >
      <div className="h-[2px] w-full bg-accent/80" aria-hidden="true" />
      <div className="p-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-accent-border bg-accent-subtle text-accent">
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-xs font-semibold text-terminal-primary">
                  {toast.name}
                </span>
                <span className="font-mono text-[10px] text-terminal-secondary">
                  {toast.code}
                </span>
                <Badge
                  variant={isGte ? "up" : "down"}
                  className="font-mono text-[10px] tabular-nums"
                >
                  {ALERT_CONDITION_LABEL[toast.condition]}{" "}
                  {ALERT_CONDITION_SYMBOL[toast.condition]}
                </Badge>
              </div>

              <div className="mt-1.5 grid grid-cols-2 gap-2 rounded border border-terminal-border-subtle bg-terminal-surface px-2 py-1.5 text-[11px]">
                <div>
                  <span className="block text-[10px] text-terminal-secondary">
                    목표가
                  </span>
                  <span className="font-mono font-medium text-terminal-primary tabular-nums">
                    {formattedTarget}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-terminal-secondary">
                    도달가
                  </span>
                  <span
                    className={cn(
                      "font-mono font-semibold tabular-nums",
                      isGte ? "text-up" : "text-down",
                    )}
                  >
                    {formattedTriggered}
                  </span>
                </div>
              </div>

              {toast.memo ? (
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-terminal-secondary">
                  {toast.memo}
                </p>
              ) : null}

              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-terminal-secondary tabular-nums">
                  {formatToastTime(toast.triggeredAt)} 도달
                </span>
                <Link
                  href={`/asset/${encodeURIComponent(toast.symbol)}`}
                  onClick={() => onDismiss(toast.id)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-accent transition-colors hover:bg-accent-subtle focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
                >
                  <span>종목 상세</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label={`${toast.name} 알림 닫기`}
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-terminal-secondary transition-colors hover:bg-terminal-elevated hover:text-terminal-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

export function AlertToastStack() {
  const toasts = useAlertsStore((state) => state.toasts);
  const dismissToast = useAlertsStore((state) => state.dismissToast);

  return (
    <section
      aria-live="polite"
      aria-atomic="false"
      aria-label="목표가 도달 알림"
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <AlertToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
      ))}
    </section>
  );
}
