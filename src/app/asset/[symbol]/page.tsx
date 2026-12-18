import type { Metadata } from "next";

import { AssetDetailView } from "@/features/asset-detail/components/asset-detail-view";

export type AssetDetailPageProps = {
  params: Promise<{ symbol: string }>;
};

const normalizeRouteSymbol = (rawSymbol: string): string => {
  try {
    return decodeURIComponent(rawSymbol).trim().toUpperCase();
  } catch (error: unknown) {
    console.warn("[asset-page] Failed to decode route symbol:", error);
    return rawSymbol.trim().toUpperCase();
  }
};

export async function generateMetadata({
  params,
}: AssetDetailPageProps): Promise<Metadata> {
  const { symbol } = await params;
  const normalizedSymbol = normalizeRouteSymbol(symbol);

  return {
    title: `${normalizedSymbol} | Hanpla Chart`,
  };
}

export default async function AssetDetailPage({
  params,
}: AssetDetailPageProps) {
  const { symbol } = await params;
  const normalizedSymbol = normalizeRouteSymbol(symbol);

  return <AssetDetailView symbol={normalizedSymbol} />;
}
