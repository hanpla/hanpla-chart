import { ASSET_CLASS } from "@/lib/market/schema";
import type { UnifiedQuote } from "@/lib/market/schema";
import { COLOR_SCHEME } from "@/lib/preferences/schema";
import type { ColorScheme } from "@/lib/preferences/schema";

export type TreemapInputItem = {
  id: string;
  weight: number;
};

export type TreemapContainerSize = {
  width: number;
  height: number;
};

export type TreemapRect = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  weight: number;
  sharePercent: number;
};

export type HeatmapWeightBasis = "marketCap" | "turnover";

export type HeatmapWeightResult = {
  weight: number;
  basis: HeatmapWeightBasis;
};

export type HeatmapTileColors = {
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  mutedTextColor: string;
};

export type HeatmapColorLegendStop = {
  label: string;
  backgroundColor: string;
  borderColor: string;
};

type ScaledItem = {
  id: string;
  weight: number;
  area: number;
  sharePercent: number;
};

type BoundsRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ColorStep = {
  backgroundColor: string;
  borderColor: string;
};

const TEXT_PRIMARY = "#F8FAFC";
const TEXT_MUTED = "#E2E8F0";

// All steps verified >= 5.0:1 contrast against both #F8FAFC and #E2E8F0 (WCAG AA).
const NEUTRAL_STEP: ColorStep = {
  backgroundColor: "#1A1D24",
  borderColor: "#2A2E38",
};

const CRIMSON_STEPS: readonly ColorStep[] = [
  { backgroundColor: "#331D22", borderColor: "#47272E" }, // 0.05% ~ 0.5%
  { backgroundColor: "#4C2027", borderColor: "#632A33" }, // 0.5% ~ 1.5%
  { backgroundColor: "#6E232D", borderColor: "#892C38" }, // 1.5% ~ 3%
  { backgroundColor: "#8D2633", borderColor: "#AB3040" }, // 3% ~ 5%
  { backgroundColor: "#AA2838", borderColor: "#C93446" }, // >= 5%
] as const;

const COBALT_STEPS: readonly ColorStep[] = [
  { backgroundColor: "#18283D", borderColor: "#223854" }, // 0.05% ~ 0.5%
  { backgroundColor: "#183358", borderColor: "#224678" }, // 0.5% ~ 1.5%
  { backgroundColor: "#184277", borderColor: "#21579B" }, // 1.5% ~ 3%
  { backgroundColor: "#1A5196", borderColor: "#2467BA" }, // 3% ~ 5%
  { backgroundColor: "#1B58A8", borderColor: "#266ECC" }, // >= 5%
] as const;

const EMERALD_STEPS: readonly ColorStep[] = [
  { backgroundColor: "#152C26", borderColor: "#1F4037" }, // 0.05% ~ 0.5%
  { backgroundColor: "#133C31", borderColor: "#1B5445" }, // 0.5% ~ 1.5%
  { backgroundColor: "#11503E", borderColor: "#186B53" }, // 1.5% ~ 3%
  { backgroundColor: "#0E614A", borderColor: "#157F61" }, // 3% ~ 5%
  { backgroundColor: "#0B6E52", borderColor: "#128D6A" }, // >= 5%
] as const;

const NEUTRAL_THRESHOLD = 0.05;

const isPositiveFinite = (value: number | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const getIntensityIndex = (absRate: number): number => {
  if (absRate >= 5) {
    return 4;
  }
  if (absRate >= 3) {
    return 3;
  }
  if (absRate >= 1.5) {
    return 2;
  }
  if (absRate >= 0.5) {
    return 1;
  }
  return 0;
};

const worstAspectRatio = (
  row: readonly ScaledItem[],
  sideLength: number,
): number => {
  if (row.length === 0 || sideLength <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  let areaSum = 0;
  let maxArea = 0;
  let minArea = Number.POSITIVE_INFINITY;

  for (const item of row) {
    areaSum += item.area;
    if (item.area > maxArea) {
      maxArea = item.area;
    }
    if (item.area < minArea) {
      minArea = item.area;
    }
  }

  if (areaSum <= 0 || minArea <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  const sideSquared = sideLength * sideLength;
  const sumSquared = areaSum * areaSum;
  return Math.max(
    (sideSquared * maxArea) / sumSquared,
    sumSquared / (sideSquared * minArea),
  );
};

const placeRow = (
  row: readonly ScaledItem[],
  bounds: BoundsRect,
  isFinalRow: boolean,
  output: TreemapRect[],
): BoundsRect => {
  let rowArea = 0;
  for (const item of row) {
    rowArea += item.area;
  }

  if (rowArea <= 0 || bounds.width <= 0 || bounds.height <= 0) {
    return bounds;
  }

  // Place along the shorter edge to keep aspect ratios as close to 1:1 as possible.
  if (bounds.width >= bounds.height) {
    const stripWidth = isFinalRow
      ? bounds.width
      : Math.min(bounds.width, rowArea / bounds.height);
    let currentY = bounds.y;
    const endY = bounds.y + bounds.height;

    for (let index = 0; index < row.length; index += 1) {
      const item = row[index];
      const isLast = index === row.length - 1;
      const itemHeight = isLast
        ? Math.max(0, endY - currentY)
        : Math.max(0, Math.min(endY - currentY, (item.area / rowArea) * bounds.height));

      output.push({
        id: item.id,
        x: bounds.x,
        y: currentY,
        width: stripWidth,
        height: itemHeight,
        weight: item.weight,
        sharePercent: item.sharePercent,
      });

      currentY += itemHeight;
    }

    return {
      x: bounds.x + stripWidth,
      y: bounds.y,
      width: Math.max(0, bounds.width - stripWidth),
      height: bounds.height,
    };
  }

  const stripHeight = isFinalRow
    ? bounds.height
    : Math.min(bounds.height, rowArea / bounds.width);
  let currentX = bounds.x;
  const endX = bounds.x + bounds.width;

  for (let index = 0; index < row.length; index += 1) {
    const item = row[index];
    const isLast = index === row.length - 1;
    const itemWidth = isLast
      ? Math.max(0, endX - currentX)
      : Math.max(0, Math.min(endX - currentX, (item.area / rowArea) * bounds.width));

    output.push({
      id: item.id,
      x: currentX,
      y: bounds.y,
      width: itemWidth,
      height: stripHeight,
      weight: item.weight,
      sharePercent: item.sharePercent,
    });

    currentX += itemWidth;
  }

  return {
    x: bounds.x,
    y: bounds.y + stripHeight,
    width: bounds.width,
    height: Math.max(0, bounds.height - stripHeight),
  };
};

/**
 * Computes a deterministic Bruls-Huizing-van Wijk squarified treemap layout.
 */
export const computeSquarifiedTreemap = (
  items: readonly TreemapInputItem[],
  container: TreemapContainerSize,
): TreemapRect[] => {
  const { width, height } = container;
  if (
    items.length === 0 ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return [];
  }

  const validItems = items
    .filter((item) => Number.isFinite(item.weight) && item.weight > 0)
    .sort((a, b) => {
      if (b.weight !== a.weight) {
        return b.weight - a.weight;
      }
      return a.id.localeCompare(b.id);
    });

  if (validItems.length === 0) {
    return [];
  }

  let totalWeight = 0;
  for (const item of validItems) {
    totalWeight += item.weight;
  }

  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return [];
  }

  const totalArea = width * height;
  const scaledItems: ScaledItem[] = validItems.map((item) => {
    const ratio = item.weight / totalWeight;
    return {
      id: item.id,
      weight: item.weight,
      area: ratio * totalArea,
      sharePercent: ratio * 100,
    };
  });

  const output: TreemapRect[] = [];
  let bounds: BoundsRect = { x: 0, y: 0, width, height };
  let row: ScaledItem[] = [];
  let index = 0;

  while (index < scaledItems.length) {
    const shortSide = Math.min(bounds.width, bounds.height);
    if (shortSide <= 0) {
      break;
    }

    const candidate = scaledItems[index];
    if (row.length === 0) {
      row.push(candidate);
      index += 1;
      continue;
    }

    const currentWorst = worstAspectRatio(row, shortSide);
    const nextRow = [...row, candidate];
    const nextWorst = worstAspectRatio(nextRow, shortSide);

    if (nextWorst <= currentWorst) {
      row.push(candidate);
      index += 1;
    } else {
      bounds = placeRow(row, bounds, false, output);
      row = [];
    }
  }

  if (row.length > 0 && bounds.width > 0 && bounds.height > 0) {
    placeRow(row, bounds, true, output);
  }

  return output;
};

/**
 * Resolves the heatmap area weight for a quote.
 * Crypto uses 24h turnover; stocks prefer marketCap and fall back to turnover when unavailable (e.g., ETFs).
 */
export const resolveHeatmapWeight = (
  quote: UnifiedQuote,
): HeatmapWeightResult => {
  if (quote.assetClass === ASSET_CLASS.CRYPTO) {
    return {
      weight: isPositiveFinite(quote.turnover) ? quote.turnover : 0,
      basis: "turnover",
    };
  }

  if (isPositiveFinite(quote.marketCap)) {
    return {
      weight: quote.marketCap,
      basis: "marketCap",
    };
  }

  return {
    weight: isPositiveFinite(quote.turnover) ? quote.turnover : 0,
    basis: "turnover",
  };
};

/**
 * Maps a daily change rate (%) and color scheme to Obsidian-harmonized tile colors
 * with guaranteed WCAG AA text contrast (>= 4.5:1).
 */
export const getHeatmapTileColors = (
  changeRate: number,
  colorScheme: ColorScheme,
): HeatmapTileColors => {
  if (!Number.isFinite(changeRate) || Math.abs(changeRate) < NEUTRAL_THRESHOLD) {
    return {
      ...NEUTRAL_STEP,
      textColor: TEXT_PRIMARY,
      mutedTextColor: TEXT_MUTED,
    };
  }

  const intensityIndex = getIntensityIndex(Math.abs(changeRate));
  const isPositive = changeRate > 0;

  let step: ColorStep;
  if (colorScheme === COLOR_SCHEME.KR) {
    step = isPositive
      ? CRIMSON_STEPS[intensityIndex]
      : COBALT_STEPS[intensityIndex];
  } else {
    step = isPositive
      ? EMERALD_STEPS[intensityIndex]
      : CRIMSON_STEPS[intensityIndex];
  }

  return {
    ...step,
    textColor: TEXT_PRIMARY,
    mutedTextColor: TEXT_MUTED,
  };
};

/**
 * Returns ordered color legend swatches synced with the active KR/Global color scheme.
 */
export const getHeatmapColorLegendStops = (
  colorScheme: ColorScheme,
): readonly HeatmapColorLegendStop[] => {
  const downSteps =
    colorScheme === COLOR_SCHEME.KR ? COBALT_STEPS : CRIMSON_STEPS;
  const upSteps =
    colorScheme === COLOR_SCHEME.KR ? CRIMSON_STEPS : EMERALD_STEPS;

  return [
    { label: "-5% 이하", ...downSteps[4] },
    { label: "-3%", ...downSteps[3] },
    { label: "-1.5%", ...downSteps[2] },
    { label: "0%", ...NEUTRAL_STEP },
    { label: "+1.5%", ...upSteps[2] },
    { label: "+3%", ...upSteps[3] },
    { label: "+5% 이상", ...upSteps[4] },
  ];
};
