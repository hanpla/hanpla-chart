import Big from "big.js";

import { CANDLE_INTERVAL } from "@/lib/market/schema";
import type { CandleInterval, CandlePoint } from "@/lib/market/schema";
import { toBig } from "@/lib/math/decimal";

export type SmaPoint = {
  time: number;
  value: number;
};

const MINUTE_SECONDS = 60;
const HOUR_SECONDS = 60 * MINUTE_SECONDS;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const MONTH_SECONDS = 30 * DAY_SECONDS;
// 1970-01-01 was a Thursday; shifting by +3 days aligns Unix weeks to Monday 00:00 UTC.
const MONDAY_WEEK_OFFSET_SECONDS = 3 * DAY_SECONDS;

/**
 * Returns the nominal duration in seconds for a candle interval.
 */
export const getIntervalSeconds = (interval: CandleInterval): number => {
  switch (interval) {
    case CANDLE_INTERVAL.M1:
      return MINUTE_SECONDS;
    case CANDLE_INTERVAL.M5:
      return 5 * MINUTE_SECONDS;
    case CANDLE_INTERVAL.M15:
      return 15 * MINUTE_SECONDS;
    case CANDLE_INTERVAL.H1:
      return HOUR_SECONDS;
    case CANDLE_INTERVAL.H4:
      return 4 * HOUR_SECONDS;
    case CANDLE_INTERVAL.D1:
      return DAY_SECONDS;
    case CANDLE_INTERVAL.W1:
      return WEEK_SECONDS;
    case CANDLE_INTERVAL.MO1:
      return MONTH_SECONDS;
  }
};

/**
 * Aligns a millisecond timestamp to its UTC candle bucket start in Unix seconds.
 */
export const getCandleBucketTime = (
  timestampMs: number,
  interval: CandleInterval,
): number => {
  const seconds = Math.floor(timestampMs / 1000);

  if (interval === CANDLE_INTERVAL.W1) {
    return (
      Math.floor((seconds + MONDAY_WEEK_OFFSET_SECONDS) / WEEK_SECONDS) *
        WEEK_SECONDS -
      MONDAY_WEEK_OFFSET_SECONDS
    );
  }

  if (interval === CANDLE_INTERVAL.MO1) {
    const date = new Date(seconds * 1000);
    return Math.floor(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000,
    );
  }

  const intervalSeconds = getIntervalSeconds(interval);
  return Math.floor(seconds / intervalSeconds) * intervalSeconds;
};

/**
 * Computes a simple moving average (SMA) series using exact decimal sliding sums.
 */
export const calculateSmaSeries = (
  candles: readonly CandlePoint[],
  period: number,
): SmaPoint[] => {
  if (!Number.isInteger(period) || period <= 0 || candles.length < period) {
    return [];
  }

  const result: SmaPoint[] = [];
  const windowValues: Big[] = [];
  let runningSum = new Big(0);

  for (const candle of candles) {
    const closeBig = toBig(candle.close);
    if (!closeBig) {
      windowValues.length = 0;
      runningSum = new Big(0);
      continue;
    }

    windowValues.push(closeBig);
    runningSum = runningSum.plus(closeBig);

    if (windowValues.length > period) {
      const removed = windowValues.shift();
      if (removed) {
        runningSum = runningSum.minus(removed);
      }
    }

    if (windowValues.length === period) {
      result.push({
        time: candle.time,
        value: runningSum.div(period).toNumber(),
      });
    }
  }

  return result;
};
