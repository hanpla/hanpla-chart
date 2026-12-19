import { NextResponse } from "next/server";

import { fetchCompareData } from "@/features/compare/server/fetch-compare";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const result = await fetchCompareData({
    rawSymbols: searchParams.get("symbols"),
    rawRange: searchParams.get("range"),
  });

  if (!result.ok) {
    const status = result.errorCode === "INVALID_PARAMS" ? 400 : 502;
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
