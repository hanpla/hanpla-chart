import { NextResponse } from "next/server";

import {
  fetchMarketQuotes,
  MARKET_QUOTE_ASSET_TYPE,
  marketQuoteAssetTypeSchema,
} from "@/lib/market/server/fetch-market-quotes";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawAssetType =
    searchParams.get("assetType") ?? MARKET_QUOTE_ASSET_TYPE.ALL;

  const parsed = marketQuoteAssetTypeSchema.safeParse(rawAssetType);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Invalid assetType query parameter. Expected one of: all, crypto, us, kr.",
      },
      {
        status: 400,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const { payload, cacheHeader } = await fetchMarketQuotes(parsed.data);

  return NextResponse.json(payload, {
    headers: {
      "X-Cache": cacheHeader,
      "Cache-Control": "no-store",
    },
  });
}
