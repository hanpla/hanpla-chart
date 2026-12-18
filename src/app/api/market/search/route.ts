import { NextResponse } from "next/server";

import { searchMarketAssets } from "@/lib/market/server/search-market";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q") ?? "";

  const result = await searchMarketAssets(rawQuery);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.message },
      {
        status: 400,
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
