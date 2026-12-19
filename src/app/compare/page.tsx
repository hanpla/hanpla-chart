import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { CompareView } from "@/features/compare/components/compare-view";
import {
  DEFAULT_COMPARE_SYMBOLS,
  MAX_COMPARE_SYMBOLS,
} from "@/features/compare/constants";
import {
  parseRangeParam,
  parseSymbolsParam,
} from "@/features/compare/schema";

export const metadata: Metadata = {
  title: "이종 자산 수익률 비교 | Hanpla Chart",
  description:
    "암호화폐, 미국 주식, 국내 주식을 동일 기준일(0.00%) 누적 수익률(%)로 정규화하여 오버레이 비교합니다.",
};

export type ComparePageProps = {
  searchParams: Promise<{
    symbols?: string | string[];
    range?: string | string[];
  }>;
};

const getFirstParam = (
  value: string | string[] | undefined,
): string | undefined => (Array.isArray(value) ? value[0] : value);

function ComparePageFallback() {
  return (
    <div className="overflow-hidden rounded-sm border border-terminal-border bg-terminal-panel">
      <div className="space-y-3 border-b border-terminal-border bg-terminal-surface px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-7 w-28" />
        </div>
      </div>
      <div className="h-[448px] bg-terminal-panel p-5">
        <Skeleton className="h-full w-full" />
      </div>
    </div>
  );
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const params = await searchParams;
  const parsedSymbols = parseSymbolsParam(
    getFirstParam(params.symbols),
    MAX_COMPARE_SYMBOLS,
  );
  const initialSymbols =
    parsedSymbols.length > 0 ? parsedSymbols : [...DEFAULT_COMPARE_SYMBOLS];
  const initialRange = parseRangeParam(getFirstParam(params.range));

  return (
    <section aria-label="이종 자산 수익률 비교">
      <Suspense fallback={<ComparePageFallback />}>
        <CompareView
          initialSymbols={initialSymbols}
          initialRange={initialRange}
        />
      </Suspense>
    </section>
  );
}
