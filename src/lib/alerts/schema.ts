import { z } from "zod";

import { assetClassSchema, currencySchema } from "../market/schema";
import type { AssetClass, Currency } from "../market/schema";

export const ALERT_CONDITION = {
  GTE: "gte",
  LTE: "lte",
} as const;

export const alertConditionSchema = z.enum([
  ALERT_CONDITION.GTE,
  ALERT_CONDITION.LTE,
]);

export type AlertCondition = z.infer<typeof alertConditionSchema>;

export const ALERT_STATUS = {
  ACTIVE: "active",
  TRIGGERED: "triggered",
  DISABLED: "disabled",
} as const;

export const alertStatusSchema = z.enum([
  ALERT_STATUS.ACTIVE,
  ALERT_STATUS.TRIGGERED,
  ALERT_STATUS.DISABLED,
]);

export type AlertStatus = z.infer<typeof alertStatusSchema>;

export const MAX_PRICE_ALERTS = 20;
export const MAX_ALERT_MEMO_LENGTH = 80;

export const ALERT_CONDITION_LABEL: Record<AlertCondition, string> = {
  [ALERT_CONDITION.GTE]: "이상 도달",
  [ALERT_CONDITION.LTE]: "이하 도달",
} as const;

export const ALERT_CONDITION_SYMBOL: Record<AlertCondition, string> = {
  [ALERT_CONDITION.GTE]: "≥",
  [ALERT_CONDITION.LTE]: "≤",
} as const;

export const ALERT_STATUS_LABEL: Record<AlertStatus, string> = {
  [ALERT_STATUS.ACTIVE]: "활성",
  [ALERT_STATUS.TRIGGERED]: "도달",
  [ALERT_STATUS.DISABLED]: "비활성",
} as const;

export const priceAlertSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().trim().min(1),
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  assetClass: assetClassSchema,
  currency: currencySchema,
  condition: alertConditionSchema,
  targetPrice: z.number().finite().positive(),
  memo: z.string().trim().max(MAX_ALERT_MEMO_LENGTH).optional(),
  status: alertStatusSchema,
  createdAt: z.number().finite(),
  triggeredAt: z.number().finite().optional(),
  triggeredPrice: z.number().finite().positive().optional(),
});

export type PriceAlert = z.infer<typeof priceAlertSchema>;

export const priceAlertsListSchema = z
  .array(priceAlertSchema)
  .max(MAX_PRICE_ALERTS);

export const alertSoundMutedSchema = z.boolean();

export type AlertCreateTarget = {
  symbol: string;
  code?: string;
  name?: string;
  assetClass?: AssetClass;
  currency?: Currency;
  currentPrice?: number;
} | null;

export type AlertToastItem = {
  id: string;
  alertId: string;
  symbol: string;
  code: string;
  name: string;
  assetClass: AssetClass;
  currency: Currency;
  condition: AlertCondition;
  targetPrice: number;
  triggeredPrice: number;
  memo?: string;
  triggeredAt: number;
};

export type CreatePriceAlertInput = {
  symbol: string;
  code: string;
  name: string;
  assetClass: AssetClass;
  currency: Currency;
  condition: AlertCondition;
  targetPrice: number;
  memo?: string;
};
