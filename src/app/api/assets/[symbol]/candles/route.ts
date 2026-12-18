import { NextResponse } from "next/server";

import { fetchAssetCandles } from "@/lib/market/server/fetch-asset-candles";

export const dynamic = "force-dynamic";

type CandlesRouteContext = {
  params: Promise<{ symbol: string }>;
};

export async function GET(
  request: Request,
  context: CandlesRouteContext,
) {
  const { symbol } = await context.params;
  let decodedSymbol: string;
  try {
    decodedSymbol = decodeURIComponent(symbol).trim().toUpperCase();
  } catch (error: unknown) {
    console.warn("[api/assets/candles] Invalid URL encoding for symbol:", error);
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
  const { searchParams } = new URL(request.url);

  const result = await fetchAssetCandles(decodedSymbol, {
    interval: searchParams.get("interval"),
    limit: searchParams.get("limit"),
    to: searchParams.get("to"),
  });

  if (!result.ok) {
    const status =
      result.errorCode === "INVALID_PARAMS"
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
