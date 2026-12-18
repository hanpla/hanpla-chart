import { NextResponse } from "next/server";

import { fetchAssetSummary } from "@/lib/market/server/fetch-asset-summary";

export const dynamic = "force-dynamic";

type SummaryRouteContext = {
  params: Promise<{ symbol: string }>;
};

export async function GET(
  _request: Request,
  context: SummaryRouteContext,
) {
  const { symbol } = await context.params;
  let decodedSymbol: string;
  try {
    decodedSymbol = decodeURIComponent(symbol).trim().toUpperCase();
  } catch (error: unknown) {
    console.warn("[api/assets/summary] Invalid URL encoding for symbol:", error);
    return NextResponse.json(
      { error: "Invalid URL encoding for symbol parameter." },
      {
        status: 400,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const result = await fetchAssetSummary(decodedSymbol);
  if (!result.ok) {
    const status =
      result.errorCode === "INVALID_SYMBOL"
        ? 400
        : result.errorCode === "NOT_FOUND"
          ? 404
          : 502;

    return NextResponse.json(
      { error: result.message },
      {
        status,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  return NextResponse.json(result.payload, {
    headers: {
      "X-Cache": result.cacheHeader,
      "Cache-Control": "no-store",
    },
  });
}
