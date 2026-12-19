"use client";

import { create } from "zustand";

import { STORAGE_KEYS } from "../preferences/schema";
import { readStoredJson, writeStoredJson } from "../preferences/storage";
import {
  ALERT_STATUS,
  alertSoundMutedSchema,
  MAX_ALERT_MEMO_LENGTH,
  MAX_PRICE_ALERTS,
  priceAlertsListSchema,
} from "./schema";
import type {
  AlertCreateTarget,
  AlertToastItem,
  CreatePriceAlertInput,
  PriceAlert,
} from "./schema";

const MAX_VISIBLE_TOASTS = 5;

export type AddAlertResult =
  | { ok: true; alert: PriceAlert }
  | { ok: false; reason: "MAX_REACHED" | "INVALID_PRICE" | "INVALID_SYMBOL" };

export type AlertsState = {
  alerts: PriceAlert[];
  toasts: AlertToastItem[];
  isSoundMuted: boolean;
  isHydrated: boolean;
  isDrawerOpen: boolean;
  isCreateDialogOpen: boolean;
  createDialogTarget: AlertCreateTarget;
  hasUnreadTriggered: boolean;
  hydrate: () => void;
  addAlert: (input: CreatePriceAlertInput) => AddAlertResult;
  removeAlert: (id: string) => void;
  toggleAlertEnabled: (id: string) => void;
  reactivateAlert: (id: string) => void;
  markTriggered: (
    id: string,
    triggeredPrice: number,
    triggeredAt: number,
  ) => boolean;
  clearTriggered: () => void;
  toggleSoundMuted: () => void;
  setSoundMuted: (isMuted: boolean) => void;
  setDrawerOpen: (isOpen: boolean) => void;
  openCreateDialog: (target?: AlertCreateTarget) => void;
  closeCreateDialog: () => void;
  dismissToast: (id: string) => void;
  clearUnreadTriggered: () => void;
};

const generateAlertId = (): string => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `alert-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const sanitizeMemo = (memo: string | undefined): string | undefined => {
  if (typeof memo !== "string") {
    return undefined;
  }
  const trimmed = memo.trim().slice(0, MAX_ALERT_MEMO_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
};

const buildReactivatedAlert = (alert: PriceAlert): PriceAlert => ({
  id: alert.id,
  symbol: alert.symbol,
  code: alert.code,
  name: alert.name,
  assetClass: alert.assetClass,
  currency: alert.currency,
  condition: alert.condition,
  targetPrice: alert.targetPrice,
  ...(alert.memo ? { memo: alert.memo } : {}),
  status: ALERT_STATUS.ACTIVE,
  createdAt: alert.createdAt,
});

export const useAlertsStore = create<AlertsState>((set, get) => ({
  alerts: [],
  toasts: [],
  isSoundMuted: false,
  isHydrated: false,
  isDrawerOpen: false,
  isCreateDialogOpen: false,
  createDialogTarget: null,
  hasUnreadTriggered: false,

  hydrate: () => {
    const storedAlerts = readStoredJson(
      STORAGE_KEYS.PRICE_ALERTS,
      priceAlertsListSchema,
      [],
    );
    const storedMuted = readStoredJson(
      STORAGE_KEYS.ALERT_SOUND_MUTED,
      alertSoundMutedSchema,
      false,
    );

    set({
      alerts: storedAlerts,
      isSoundMuted: storedMuted,
      isHydrated: true,
    });
  },

  addAlert: (input) => {
    const symbol = input.symbol.trim().toUpperCase();
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();

    if (symbol.length === 0 || code.length === 0 || name.length === 0) {
      return { ok: false, reason: "INVALID_SYMBOL" };
    }

    if (!Number.isFinite(input.targetPrice) || input.targetPrice <= 0) {
      return { ok: false, reason: "INVALID_PRICE" };
    }

    const currentAlerts = get().alerts;
    if (currentAlerts.length >= MAX_PRICE_ALERTS) {
      return { ok: false, reason: "MAX_REACHED" };
    }

    const sanitizedMemo = sanitizeMemo(input.memo);
    const newAlert: PriceAlert = {
      id: generateAlertId(),
      symbol,
      code,
      name,
      assetClass: input.assetClass,
      currency: input.currency,
      condition: input.condition,
      targetPrice: input.targetPrice,
      ...(sanitizedMemo ? { memo: sanitizedMemo } : {}),
      status: ALERT_STATUS.ACTIVE,
      createdAt: Date.now(),
    };

    const nextAlerts = [newAlert, ...currentAlerts];
    writeStoredJson(STORAGE_KEYS.PRICE_ALERTS, nextAlerts);
    set({ alerts: nextAlerts });

    return { ok: true, alert: newAlert };
  },

  removeAlert: (id) => {
    const currentAlerts = get().alerts;
    const nextAlerts = currentAlerts.filter((item) => item.id !== id);
    if (nextAlerts.length === currentAlerts.length) {
      return;
    }

    writeStoredJson(STORAGE_KEYS.PRICE_ALERTS, nextAlerts);
    set({ alerts: nextAlerts });
  },

  toggleAlertEnabled: (id) => {
    const currentAlerts = get().alerts;
    let hasChanged = false;

    const nextAlerts = currentAlerts.map((item) => {
      if (item.id !== id) {
        return item;
      }
      if (item.status === ALERT_STATUS.ACTIVE) {
        hasChanged = true;
        return { ...item, status: ALERT_STATUS.DISABLED };
      }
      if (item.status === ALERT_STATUS.DISABLED) {
        hasChanged = true;
        return buildReactivatedAlert(item);
      }
      return item;
    });

    if (!hasChanged) {
      return;
    }

    writeStoredJson(STORAGE_KEYS.PRICE_ALERTS, nextAlerts);
    set({ alerts: nextAlerts });
  },

  reactivateAlert: (id) => {
    const currentAlerts = get().alerts;
    let hasChanged = false;

    const nextAlerts = currentAlerts.map((item) => {
      if (item.id !== id || item.status === ALERT_STATUS.ACTIVE) {
        return item;
      }
      hasChanged = true;
      return buildReactivatedAlert(item);
    });

    if (!hasChanged) {
      return;
    }

    writeStoredJson(STORAGE_KEYS.PRICE_ALERTS, nextAlerts);
    set({ alerts: nextAlerts });
  },

  markTriggered: (id, triggeredPrice, triggeredAt) => {
    if (!Number.isFinite(triggeredPrice) || triggeredPrice <= 0) {
      return false;
    }

    const { alerts: currentAlerts, toasts: currentToasts, isDrawerOpen } =
      get();
    const targetAlert = currentAlerts.find((item) => item.id === id);

    if (!targetAlert || targetAlert.status !== ALERT_STATUS.ACTIVE) {
      return false;
    }

    const safeTriggeredAt = Number.isFinite(triggeredAt)
      ? triggeredAt
      : Date.now();

    const updatedAlert: PriceAlert = {
      ...targetAlert,
      status: ALERT_STATUS.TRIGGERED,
      triggeredAt: safeTriggeredAt,
      triggeredPrice,
    };

    const nextAlerts = currentAlerts.map((item) =>
      item.id === id ? updatedAlert : item,
    );

    const newToast: AlertToastItem = {
      id: generateAlertId(),
      alertId: targetAlert.id,
      symbol: targetAlert.symbol,
      code: targetAlert.code,
      name: targetAlert.name,
      assetClass: targetAlert.assetClass,
      currency: targetAlert.currency,
      condition: targetAlert.condition,
      targetPrice: targetAlert.targetPrice,
      triggeredPrice,
      ...(targetAlert.memo ? { memo: targetAlert.memo } : {}),
      triggeredAt: safeTriggeredAt,
    };

    const nextToasts = [newToast, ...currentToasts].slice(0, MAX_VISIBLE_TOASTS);

    writeStoredJson(STORAGE_KEYS.PRICE_ALERTS, nextAlerts);
    set({
      alerts: nextAlerts,
      toasts: nextToasts,
      hasUnreadTriggered: isDrawerOpen ? false : true,
    });

    return true;
  },

  clearTriggered: () => {
    const currentAlerts = get().alerts;
    const nextAlerts = currentAlerts.filter(
      (item) => item.status !== ALERT_STATUS.TRIGGERED,
    );
    if (nextAlerts.length === currentAlerts.length) {
      return;
    }

    writeStoredJson(STORAGE_KEYS.PRICE_ALERTS, nextAlerts);
    set({ alerts: nextAlerts, hasUnreadTriggered: false });
  },

  toggleSoundMuted: () => {
    const nextMuted = !get().isSoundMuted;
    writeStoredJson(STORAGE_KEYS.ALERT_SOUND_MUTED, nextMuted);
    set({ isSoundMuted: nextMuted });
  },

  setSoundMuted: (isMuted) => {
    writeStoredJson(STORAGE_KEYS.ALERT_SOUND_MUTED, isMuted);
    set({ isSoundMuted: isMuted });
  },

  setDrawerOpen: (isOpen) => {
    set((state) => ({
      isDrawerOpen: isOpen,
      hasUnreadTriggered: isOpen ? false : state.hasUnreadTriggered,
    }));
  },

  openCreateDialog: (target) => {
    set({
      isCreateDialogOpen: true,
      createDialogTarget: target ?? null,
    });
  },

  closeCreateDialog: () => {
    set({
      isCreateDialogOpen: false,
      createDialogTarget: null,
    });
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    }));
  },

  clearUnreadTriggered: () => {
    set((state) =>
      state.hasUnreadTriggered ? { hasUnreadTriggered: false } : state,
    );
  },
}));
