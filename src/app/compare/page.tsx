import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function ComparePage() {
  return (
    <section aria-label="이종 자산 수익률 비교">
      <div className="overflow-hidden rounded-sm border border-terminal-border bg-terminal-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-terminal-border bg-terminal-surface px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-sm font-semibold tracking-tight text-terminal-primary">
              이종 자산 수익률 비교
            </h1>
            <span className="rounded-[3px] border border-accent-border bg-accent-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-accent">
              PHASE 2
            </span>
          </div>

          <Button asChild variant="outline" size="sm" className="h-7 rounded">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>대시보드</span>
            </Link>
          </Button>
        </div>

        <div className="px-4 py-10 sm:px-5">
          <p className="max-w-xl text-xs leading-relaxed text-terminal-secondary">
            암호화폐, 미국 주식, 국내 주식을 동일 기준일(0%)로 정규화하여
            오버레이 비교하는 멀티-에셋 수익률 차트는 Phase 2에서 제공됩니다.
          </p>
        </div>
      </div>
    </section>
  );
}
