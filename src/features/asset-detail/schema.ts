import { z } from "zod";

import {
  assetSummarySchema,
  candleIntervalSchema,
  candlePointSchema,
} from "@/lib/market/schema";

export const assetSummaryResponseSchema = z.object({
  summary: assetSummarySchema,
  usdKrwRate: z.number().nullable(),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

export type AssetSummaryResponse = z.infer<typeof assetSummaryResponseSchema>;

export const assetCandlesResponseSchema = z.object({
  symbol: z.string().min(1),
  interval: candleIntervalSchema,
  candles: z.array(candlePointSchema),
  isStale: z.boolean(),
  updatedAt: z.number(),
});

export type AssetCandlesResponse = z.infer<typeof assetCandlesResponseSchema>;
