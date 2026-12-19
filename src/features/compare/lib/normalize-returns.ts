import Big from "big.js";

import type { AssetClass, CandlePoint, Currency } from "@/lib/market/schema";
import { calculateNormalizedReturn, toBig } from "@/lib/math/decimal";

import { COMPARE_RANGE } from "../schema";
import type {
  CompareFailedSymbol,
  ComparePoint,
  CompareRange,
  CompareResponse,
  CompareSeries,
} from "../schema";

export type RawCompareAsset = {
  symbol: string;
  code: string;
  name: string;
  englishName: string;
  assetClass: AssetClass;
  currency: Currency;
  candles: readonly CandlePoint[];
  isStale: boolean;
};

export type NormalizeCompareInput = {
  range: CompareRange;
  assets: readonly RawCompareAsset[];
  initialFailed?: readonly CompareFailedSymbol[];
  now?: Date;
  updatedAt?: number;
};

const padTwo = (value: number): string => String(value).padStart(2, "0");

const formatUtcDate = (year: number, monthIndex: number, day: number): string => {
  const date = new Date(Date.UTC(year, monthIndex, day));
  return `${date.getUTCFullYear()}-${padTwo(date.getUTCMonth() + 1)}-${padTwo(date.getUTCDate())}`;
};

const subtractUtcMonthsClamped = (
  year: number,
  monthIndex: number,
  day: number,
  monthsToSubtract: number,
): string => {
  const totalMonths = year * 12 + monthIndex - monthsToSubtract;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDayInMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(day, maxDayInMonth);
  return formatUtcDate(targetYear, targetMonth, clampedDay);
};

/**
 * Converts a Unix timestamp (seconds) into a UTC `YYYY-MM-DD` date key.
 */
export const toUtcDateKey = (unixSeconds: number): string => {
  const date = new Date(unixSeconds * 1000);
  return `${date.getUTCFullYear()}-${padTwo(date.getUTCMonth() + 1)}-${padTwo(date.getUTCDate())}`;
};

/**
 * Resolves the inclusive UTC cutoff start date (`YYYY-MM-DD`) for a compare range.
 */
export const getRangeCutoffDate = (
  range: CompareRange,
  now: Date = new Date(),
): string => {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();

  switch (range) {
    case COMPARE_RANGE.W1:
      return formatUtcDate(year, month, day - 7);
    case COMPARE_RANGE.M1:
      return subtractUtcMonthsClamped(year, month, day, 1);
    case COMPARE_RANGE.M3:
      return subtractUtcMonthsClamped(year, month, day, 3);
    case COMPARE_RANGE.M6:
      return subtractUtcMonthsClamped(year, month, day, 6);
    case COMPARE_RANGE.YTD:
      return formatUtcDate(year, 0, 1);
    case COMPARE_RANGE.Y1:
      return subtractUtcMonthsClamped(year, month, day, 12);
  }
};

const normalizeZero = (value: number): number => (Object.is(value, -0) ? 0 : value);

type PreparedAsset = {
  asset: RawCompareAsset;
  closeByDate: Map<string, number>;
  inRangeDates: string[];
  priorClose: number | null;
};

const prepareAssetCandles = (
  asset: RawCompareAsset,
  cutoffDate: string,
): PreparedAsset => {
  const latestByDate = new Map<string, { time: number; close: number }>();

  for (const candle of asset.candles) {
    if (
      !Number.isFinite(candle.time) ||
      !Number.isFinite(candle.close) ||
      candle.close <= 0
    ) {
      continue;
    }

    const dateKey = toUtcDateKey(candle.time);
    const existing = latestByDate.get(dateKey);
    if (!existing || candle.time >= existing.time) {
      latestByDate.set(dateKey, { time: candle.time, close: candle.close });
    }
  }

  const sortedDates = Array.from(latestByDate.keys()).sort();
  const closeByDate = new Map<string, number>();
  const inRangeDates: string[] = [];
  let priorClose: number | null = null;

  for (const dateKey of sortedDates) {
    const entry = latestByDate.get(dateKey);
    if (!entry) {
      continue;
    }
    closeByDate.set(dateKey, entry.close);
    if (dateKey < cutoffDate) {
      priorClose = entry.close;
    } else {
      inRangeDates.push(dateKey);
    }
  }

  return { asset, closeByDate, inRangeDates, priorClose };
};

const buildNormalizedSeries = (
  prepared: PreparedAsset,
  unionDates: readonly string[],
): CompareSeries | null => {
  const { asset, closeByDate, inRangeDates, priorClose } = prepared;
  if (inRangeDates.length === 0 || unionDates.length === 0) {
    return null;
  }

  let baseDate: string | null = null;
  let basePrice: number | null = null;
  let lastClose: number | null = priorClose;
  const points: ComparePoint[] = [];

  for (const date of unionDates) {
    const actualClose = closeByDate.get(date);
    let effectivePrice: number | null = null;
    let isCarryForward = false;

    if (actualClose !== undefined) {
      effectivePrice = actualClose;
      lastClose = actualClose;
      isCarryForward = false;
    } else if (lastClose !== null) {
      effectivePrice = lastClose;
      isCarryForward = true;
    }

    if (effectivePrice === null) {
      continue;
    }

    if (basePrice === null || baseDate === null) {
      baseDate = date;
      basePrice = effectivePrice;
    }

    const returnPercent = calculateNormalizedReturn(effectivePrice, basePrice);
    if (returnPercent === null) {
      continue;
    }

    points.push({
      date,
      returnPercent: normalizeZero(returnPercent),
      price: effectivePrice,
      isCarryForward,
    });
  }

  if (points.length === 0 || baseDate === null || basePrice === null) {
    return null;
  }

  const lastPoint = points[points.length - 1];
  const basePriceBig = toBig(basePrice);
  if (!lastPoint || !basePriceBig || basePriceBig.lte(0)) {
    return null;
  }

  let maxReturnBig = toBig(points[0].returnPercent) ?? new Big(0);
  let peakPriceBig = basePriceBig;
  let maxDrawdownBig = new Big(0);

  for (const point of points) {
    const pointReturnBig = toBig(point.returnPercent);
    if (pointReturnBig && pointReturnBig.gt(maxReturnBig)) {
      maxReturnBig = pointReturnBig;
    }

    const pointPriceBig = toBig(point.price);
    if (!pointPriceBig || pointPriceBig.lte(0)) {
      continue;
    }

    if (pointPriceBig.gt(peakPriceBig)) {
      peakPriceBig = pointPriceBig;
    } else if (peakPriceBig.gt(0)) {
      const drawdown = pointPriceBig
        .minus(peakPriceBig)
        .div(peakPriceBig)
        .times(100);
      if (drawdown.lt(maxDrawdownBig)) {
        maxDrawdownBig = drawdown;
      }
    }
  }

  const periodReturn = normalizeZero(
    (toBig(lastPoint.returnPercent) ?? new Big(0))
      .round(2, Big.roundHalfUp)
      .toNumber(),
  );
  const maxReturn = normalizeZero(
    maxReturnBig.round(2, Big.roundHalfUp).toNumber(),
  );
  const maxDrawdown = normalizeZero(
    maxDrawdownBig.round(2, Big.roundHalfUp).toNumber(),
  );

  return {
    symbol: asset.symbol,
    code: asset.code,
    name: asset.name,
    englishName: asset.englishName,
    assetClass: asset.assetClass,
    currency: asset.currency,
    baseDate,
    basePrice,
    latestPrice: lastPoint.price,
    periodReturn,
    maxReturn,
    maxDrawdown,
    points,
    isStale: asset.isStale,
  };
};

/**
 * Aligns heterogeneous multi-asset daily candles onto a shared UTC union calendar,
 * forward-fills non-trading days, and calculates normalized cumulative returns and MDD
 * using exact decimal arithmetic (`big.js`).
 */
export const normalizeCompareSeries = ({
  range,
  assets,
  initialFailed = [],
  now = new Date(),
  updatedAt = Date.now(),
}: NormalizeCompareInput): CompareResponse => {
  const cutoffDate = getRangeCutoffDate(range, now);
  const failedSymbols: CompareFailedSymbol[] = [...initialFailed];
  const preparedList: PreparedAsset[] = [];
  const unionDateSet = new Set<string>();

  for (const asset of assets) {
    const prepared = prepareAssetCandles(asset, cutoffDate);
    if (prepared.inRangeDates.length === 0) {
      failedSymbols.push({
        symbol: asset.symbol,
        reason: "선택 기간 내 유효한 거래 데이터가 없습니다.",
      });
      continue;
    }

    for (const date of prepared.inRangeDates) {
      unionDateSet.add(date);
    }
    preparedList.push(prepared);
  }

  const unionDates = Array.from(unionDateSet).sort();
  const series: CompareSeries[] = [];

  for (const prepared of preparedList) {
    const normalized = buildNormalizedSeries(prepared, unionDates);
    if (!normalized) {
      failedSymbols.push({
        symbol: prepared.asset.symbol,
        reason: "수익률 정규화에 실패했습니다.",
      });
      continue;
    }
    series.push(normalized);
  }

  return {
    range,
    dates: unionDates,
    series,
    failedSymbols,
    isStale: series.some((item) => item.isStale),
    updatedAt,
  };
};
