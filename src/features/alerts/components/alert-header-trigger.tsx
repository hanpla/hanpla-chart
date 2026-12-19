"use client";

import { Bell, BellRing } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import { ALERT_STATUS } from "@/lib/alerts/schema";
import { cn } from "@/lib/utils";

export function AlertHeaderTrigger() {
  const activeCount = useAlertsStore((state) => {
    let count = 0;
    for (const alert of state.alerts) {
      if (alert.status === ALERT_STATUS.ACTIVE) {
        count += 1;
      }
    }
    return count;
  });

  const hasUnreadTriggered = useAlertsStore(
    (state) => state.hasUnreadTriggered,
  );
  const isDrawerOpen = useAlertsStore((state) => state.isDrawerOpen);

  const handleToggleDrawer = () => {
    const store = useAlertsStore.getState();
    store.setDrawerOpen(!store.isDrawerOpen);
  };

  const hasActiveAlerts = activeCount > 0;
  const ariaLabel = hasUnreadTriggered
    ? `목표가 알림 열기 (새 도달 알림 있음, 활성 ${activeCount}건)`
    : hasActiveAlerts
      ? `목표가 알림 열기 (활성 ${activeCount}건)`
      : "목표가 알림 열기";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleToggleDrawer}
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          aria-expanded={isDrawerOpen}
          className={cn(
            "relative h-8 w-8 shrink-0 justify-center rounded border-terminal-border bg-terminal-surface px-0 text-terminal-secondary transition-colors duration-150 ease-out hover:border-[#2e323d] hover:bg-terminal-panel hover:text-terminal-primary",
            hasActiveAlerts && "sm:w-auto sm:gap-1.5 sm:px-2",
            (hasUnreadTriggered || isDrawerOpen) &&
              "border-accent-border bg-accent-subtle text-terminal-primary",
          )}
        >
          <span className="relative inline-flex items-center justify-center">
            {hasUnreadTriggered ? (
              <BellRing
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-accent"
              />
            ) : (
              <Bell
                aria-hidden="true"
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  hasActiveAlerts ? "text-accent" : "text-terminal-secondary",
                )}
              />
            )}
            {hasUnreadTriggered ? (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-accent animate-pulse"
              />
            ) : hasActiveAlerts ? (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-accent sm:hidden"
              />
            ) : null}
          </span>

          {hasActiveAlerts ? (
            <span className="hidden rounded-[3px] bg-accent-subtle px-1 py-0.5 font-mono text-[10px] leading-none font-semibold text-accent tabular-nums sm:inline-block">
              {activeCount}
            </span>
          ) : null}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p className="font-medium">목표가 알림</p>
        <p className="mt-0.5 text-[11px] text-terminal-secondary">
          {hasUnreadTriggered
            ? "목표가에 도달한 알림이 있습니다."
            : hasActiveAlerts
              ? `활성 알림 ${activeCount}건 모니터링 중`
              : "클릭하여 목표가 알림 관리"}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
