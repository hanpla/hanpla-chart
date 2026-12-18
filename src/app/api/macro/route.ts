import { NextResponse } from "next/server";

import { fetchMacroSnapshot } from "@/features/macro/server/fetch-macro";

export const dynamic = "force-dynamic";

export async function GET() {
  const { snapshot, cacheHeader } = await fetchMacroSnapshot();

  return NextResponse.json(snapshot, {
    headers: {
      "X-Cache": cacheHeader,
      "Cache-Control": "no-store",
    },
  });
}
