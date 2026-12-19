"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  Bell,
  Info,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import {
  ALERT_CONDITION,
  ALERT_CONDITION_LABEL,
  ALERT_CONDITION_SYMBOL,
  ALERT_STATUS,
  ALERT_STATUS_LABEL,
  MAX_PRICE_ALERTS,
} from "@/lib/alerts/schema";
import type { AlertStatus, PriceAlert } from "@/lib/alerts/schema";
import { useRealtimeQuoteStore } from "@/lib/market/realtime-store";
import { ASSET_CLASS } from "@/lib/market/schema";
import type { AssetClass } from "@/lib/market/schema";
import { calculateChangeRate } from "@/lib/math/decimal";
import { formatChangeRate, formatPrice } from "@/lib/math/format-price";
import { cn } from "@/lib/utils";

type AlertFilterTab = "all" | AlertStatus;

type BrowserPermissionState =
  | NotificationPermission
  | "unsupported"
  | "unknown";

const FILTER_TABS: readonly { value: AlertFilterTab; label: string }[] = [
  { value: "all", label: "전체" },
  { value: ALERT_STATUS.ACTIVE, label: "활성" },
  { value: ALERT_STATUS.TRIGGERED, label: "도달" },
  { value: ALERT_STATUS.DISABLED, label: "비활성" },
] as const;

const ASSET_BADGE_LABEL: Record<AssetClass, string> = {
  [ASSET_CLASS.CRYPTO]: "COIN",
  [ASSET_CLASS.US_STOCK]: "US",
  [ASSET_CLASS.KR_STOCK]: "KR",
} as const;

const permissionListeners = new Set<() => void>();

const notifyPermissionListeners = (): void => {
  for (const listener of permissionListeners) {
    listener();
  }
};

const subscribeNotificationPermission = (callback: () => void): (() => void) => {
  permissionListeners.add(callback);
  if (typeof window !== "undefined") {
    window.addEventListener("focus", callback);
  }
  return () => {
    permissionListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("focus", callback);
    }
  };
};

const getNotificationPermissionSnapshot = (): BrowserPermissionState => {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
};

const getNotificationPermissionServerSnapshot = (): BrowserPermissionState =>
  "unknown";

const formatTriggeredTimestamp = (timestamp: number): string => {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${month}/${day} ${hours}:${minutes}:${seconds}`;
};

type AlertCardProps = {
  alert: PriceAlert;
  onNavigate: () => void;
  onToggleEnabled: (id: string) => void;
  onReactivate: (id: string) => void;
  onRemove: (id: string) => void;
};

function AlertCard({
  alert,
  onNavigate,
  onToggleEnabled,
  onReactivate,
  onRemove,
}: AlertCardProps) {
  const liveQuote = useRealtimeQuoteStore((state) => state.quotes[alert.symbol]);

  const isGte = alert.condition === ALERT_CONDITION.GTE;
  const isActive = alert.status === ALERT_STATUS.ACTIVE;
  const isTriggered = alert.status === ALERT_STATUS.TRIGGERED;
  const isDisabled = alert.status === ALERT_STATUS.DISABLED;

  const hasLivePrice =
    liveQuote !== undefined &&
    Number.isFinite(liveQuote.price) &&
    liveQuote.price > 0;
  const gapPercent =
    hasLivePrice && liveQuote
      ? calculateChangeRate(alert.targetPrice, liveQuote.price)
      : null;

  const formattedTarget = formatPrice(
    alert.targetPrice,
    alert.currency,
    alert.assetClass,
    { shouldShowSymbol: true },
  );
  const formattedCurrent =
    hasLivePrice && liveQuote
      ? formatPrice(liveQuote.price, alert.currency, alert.assetClass, {
          shouldShowSymbol: true,
        })
      : "-";
  const formattedTriggered =
    alert.triggeredPrice !== undefined
      ? formatPrice(alert.triggeredPrice, alert.currency, alert.assetClass, {
          shouldShowSymbol: true,
        })
      : null;

  const statusBadgeVariant = isActive
    ? "warning"
    : isTriggered
      ? isGte
        ? "up"
        : "down"
      : "muted";

  return (
    <article
      className={cn(
        "rounded-md border bg-terminal-surface p-3 transition-colors duration-150",
        isTriggered
          ? "border-accent-border bg-accent-subtle/20"
          : isDisabled
            ? "border-terminal-border-subtle opacity-80"
            : "border-terminal-border hover:border-[#2e323d]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/asset/${encodeURIComponent(alert.symbol)}`}
          onClick={onNavigate}
          className="group flex min-w-0 flex-1 items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70"
        >
          <Badge
            variant="default"
            className={cn(
              "shrink-0 font-mono text-[10px] font-semibold tracking-wider",
              alert.assetClass === ASSET_CLASS.CRYPTO &&
                "border-accent-border/70 bg-accent-subtle/60 text-accent",
            )}
          >
            {ASSET_BADGE_LABEL[alert.assetClass]}
          </Badge>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-terminal-primary transition-colors group-hover:text-white">
              {alert.name}
            </div>
            <div className="font-mono text-[11px] text-terminal-secondary">
              {alert.code}
            </div>
          </div>
        </Link>

        <Badge
          variant={statusBadgeVariant}
          className="shrink-0 font-medium text-[10px]"
        >
          {ALERT_STATUS_LABEL[alert.status]}
        </Badge>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-terminal-border-subtle pt-2.5">
        <div className="flex items-center gap-2">
          <Badge
            variant={isGte ? "up" : "down"}
            className="font-mono text-[10px] tabular-nums"
          >
            {ALERT_CONDITION_LABEL[alert.condition]}{" "}
            {ALERT_CONDITION_SYMBOL[alert.condition]}
          </Badge>
          <span className="font-mono text-sm font-semibold text-terminal-primary tabular-nums">
            {formattedTarget}
          </span>
        </div>

        <div className="text-right font-mono text-[11px] tabular-nums">
          <span className="text-terminal-secondary">현재가 </span>
          <span className="font-medium text-terminal-primary">
            {formattedCurrent}
          </span>
          {gapPercent !== null ? (
            <span
              className={cn(
                "ml-1.5 font-medium",
                gapPercent > 0
                  ? "text-up"
                  : gapPercent < 0
                    ? "text-down"
                    : "text-terminal-secondary",
              )}
            >
              ({formatChangeRate(gapPercent)})
            </span>
          ) : null}
        </div>
      </div>

      {isTriggered && alert.triggeredAt !== undefined ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 rounded border border-terminal-border-subtle bg-terminal-bg/60 px-2 py-1 font-mono text-[11px] tabular-nums">
          <span className="text-terminal-secondary">
            도달 시각 {formatTriggeredTimestamp(alert.triggeredAt)}
          </span>
          {formattedTriggered ? (
            <span
              className={cn(
                "font-semibold",
                isGte ? "text-up" : "text-down",
              )}
            >
              도달가 {formattedTriggered}
            </span>
          ) : null}
        </div>
      ) : null}

      {alert.memo ? (
        <p className="mt-2 rounded border border-terminal-border-subtle bg-terminal-bg/40 px-2 py-1 text-[11px] leading-relaxed text-terminal-secondary break-words">
          {alert.memo}
        </p>
      ) : null}

      <div className="mt-2.5 flex items-center justify-end gap-1.5">
        {isTriggered ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onReactivate(alert.id)}
            aria-label={`${alert.name} 알림 재활성화`}
            className="h-7 gap-1 px-2 text-[11px]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>재활성화</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onToggleEnabled(alert.id)}
            aria-label={
              isActive
                ? `${alert.name} 알림 일시정지`
                : `${alert.name} 알림 재개`
            }
            className="h-7 gap-1 px-2 text-[11px]"
          >
            {isActive ? (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                <span>일시정지</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>재개</span>
              </>
            )}
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onRemove(alert.id)}
          aria-label={`${alert.name} 알림 삭제`}
          className="h-7 gap-1 px-2 text-[11px] text-terminal-secondary hover:text-rose-300"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          <span>삭제</span>
        </Button>
      </div>
    </article>
  );
}

export function AlertDrawer() {
  const isDrawerOpen = useAlertsStore((state) => state.isDrawerOpen);
  const alerts = useAlertsStore((state) => state.alerts);
  const isSoundMuted = useAlertsStore((state) => state.isSoundMuted);
  const setDrawerOpen = useAlertsStore((state) => state.setDrawerOpen);
  const openCreateDialog = useAlertsStore((state) => state.openCreateDialog);
  const toggleSoundMuted = useAlertsStore((state) => state.toggleSoundMuted);
  const toggleAlertEnabled = useAlertsStore(
    (state) => state.toggleAlertEnabled,
  );
  const reactivateAlert = useAlertsStore((state) => state.reactivateAlert);
  const removeAlert = useAlertsStore((state) => state.removeAlert);
  const clearTriggered = useAlertsStore((state) => state.clearTriggered);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [filterTab, setFilterTab] = useState<AlertFilterTab>("all");
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);

  const permission = useSyncExternalStore(
    subscribeNotificationPermission,
    getNotificationPermissionSnapshot,
    getNotificationPermissionServerSnapshot,
  );

  const counts = useMemo(() => {
    let active = 0;
    let triggered = 0;
    let disabled = 0;

    for (const alert of alerts) {
      if (alert.status === ALERT_STATUS.ACTIVE) {
        active += 1;
      } else if (alert.status === ALERT_STATUS.TRIGGERED) {
        triggered += 1;
      } else {
        disabled += 1;
      }
    }

    return {
      all: alerts.length,
      [ALERT_STATUS.ACTIVE]: active,
      [ALERT_STATUS.TRIGGERED]: triggered,
      [ALERT_STATUS.DISABLED]: disabled,
    };
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    if (filterTab === "all") {
      return alerts;
    }
    return alerts.filter((alert) => alert.status === filterTab);
  }, [alerts, filterTab]);

  const isMaxReached = alerts.length >= MAX_PRICE_ALERTS;

  const handleRequestPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    setIsRequestingPermission(true);
    try {
      await Notification.requestPermission();
    } catch (error: unknown) {
      // Permission prompt failures fall back to in-app toast notifications.
      console.warn(
        "[alerts] Failed to request notification permission:",
        error,
      );
    } finally {
      setIsRequestingPermission(false);
      notifyPermissionListeners();
    }
  };

  const handleOpenCreate = () => {
    if (isMaxReached) {
      return;
    }
    openCreateDialog(null);
  };

  return (
    <Dialog.Root open={isDrawerOpen} onOpenChange={setDrawerOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <Dialog.Content
          aria-describedby="alert-drawer-disclaimer"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            closeButtonRef.current?.focus();
          }}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col border-l border-terminal-border bg-terminal-panel shadow-2xl shadow-black/75 focus:outline-none"
        >
          <header className="flex items-center justify-between gap-2 border-b border-terminal-border bg-terminal-surface px-4 py-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
              <Dialog.Title className="text-sm font-semibold text-terminal-primary">
                목표가 알림
              </Dialog.Title>
              <span className="rounded-[3px] border border-terminal-border bg-terminal-bg px-1.5 py-0.5 font-mono text-[11px] font-medium text-terminal-secondary tabular-nums">
                {alerts.length} / {MAX_PRICE_ALERTS}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={toggleSoundMuted}
                    aria-pressed={isSoundMuted}
                    aria-label={isSoundMuted ? "알림음 켜기" : "알림음 끄기"}
                    className={cn(
                      "h-8 w-8",
                      !isSoundMuted && "text-accent hover:text-accent",
                    )}
                  >
                    {isSoundMuted ? (
                      <VolumeX className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>{isSoundMuted ? "알림음 꺼짐" : "알림음 켜짐"}</p>
                  <p className="mt-0.5 text-[11px] text-terminal-secondary">
                    클릭하여 효과음 {isSoundMuted ? "활성화" : "음소거"}
                  </p>
                </TooltipContent>
              </Tooltip>

              <Dialog.Close asChild>
                <Button
                  ref={closeButtonRef}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="알림 패널 닫기"
                  className="h-8 w-8"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Dialog.Close>
            </div>
          </header>

          <div
            id="alert-drawer-disclaimer"
            className="flex items-center gap-2 border-b border-terminal-border-subtle bg-terminal-bg/70 px-4 py-2 text-[11px] text-terminal-secondary"
          >
            <Info className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            <span>브라우저 탭이 열려 있는 동안 알림이 동작합니다.</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-terminal-border px-4 py-2.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  permission === "granted"
                    ? "bg-emerald-400"
                    : permission === "denied"
                      ? "bg-rose-400"
                      : "bg-accent",
                )}
              />
              <span className="text-terminal-secondary">
                {permission === "granted"
                  ? "브라우저 알림 허용됨"
                  : permission === "default"
                    ? "브라우저 알림 미설정"
                    : permission === "denied"
                      ? "차단됨 — 앱 내 토스트로 안내"
                      : permission === "unsupported"
                        ? "브라우저 알림 미지원 — 앱 내 토스트로 안내"
                        : "알림 권한 확인 중"}
              </span>
            </div>

            {permission === "default" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isRequestingPermission}
                onClick={handleRequestPermission}
                className="h-7 px-2.5 text-[11px]"
              >
                브라우저 알림 허용
              </Button>
            ) : null}
          </div>

          <div className="space-y-2.5 border-b border-terminal-border bg-terminal-surface/50 px-4 py-3">
            <div
              role="group"
              aria-label="알림 상태 필터"
              className="grid grid-cols-4 gap-1 rounded border border-terminal-border bg-terminal-bg p-1"
            >
              {FILTER_TABS.map((tab) => {
                const isSelected = filterTab === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFilterTab(tab.value)}
                    className={cn(
                      "inline-flex cursor-pointer items-center justify-center gap-1 rounded-[3px] px-1.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70",
                      isSelected
                        ? "bg-terminal-elevated text-terminal-primary"
                        : "text-terminal-secondary hover:text-terminal-primary",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] text-terminal-secondary tabular-nums">
                      {counts[tab.value]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isMaxReached}
                onClick={handleOpenCreate}
                className="h-8 gap-1 px-3"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>새 알림 추가</span>
              </Button>

              {counts[ALERT_STATUS.TRIGGERED] > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearTriggered}
                  className="h-8 px-2.5 text-[11px]"
                >
                  도달 완료 정리
                </Button>
              ) : isMaxReached ? (
                <span className="text-[11px] text-accent">
                  최대 {MAX_PRICE_ALERTS}개 도달
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {alerts.length === 0 ? (
              <EmptyState
                className="border-dashed bg-terminal-surface/50 py-10"
                icon={<Bell className="h-5 w-5 text-accent" />}
                title="등록된 목표가 알림이 없습니다"
                description="코인, 미국 주식, 국내 주식의 목표가를 설정하고 도달 시 즉시 알림을 받아보세요."
                action={
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleOpenCreate}
                    className="h-8 gap-1 px-3"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>첫 알림 추가</span>
                  </Button>
                }
              />
            ) : filteredAlerts.length === 0 ? (
              <div className="rounded-md border border-dashed border-terminal-border bg-terminal-surface/40 px-4 py-10 text-center text-xs text-terminal-secondary">
                해당 상태의 알림이 없습니다.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredAlerts.map((alert) => (
                  <AlertCard
                    key={alert.id}
                    alert={alert}
                    onNavigate={() => setDrawerOpen(false)}
                    onToggleEnabled={toggleAlertEnabled}
                    onReactivate={reactivateAlert}
                    onRemove={removeAlert}
                  />
                ))}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
