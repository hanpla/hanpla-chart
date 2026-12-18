import { Badge } from "@/components/ui/badge";

export default function ComparePage() {
  return (
    <section className="space-y-4">
      <div className="rounded-lg border border-terminal-border bg-terminal-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold text-terminal-primary">
              이종 자산 수익률 비교
            </h1>
            <p className="mt-1 text-xs text-terminal-secondary">
              코인·미국 주식·국내 주식의 정규화(%) 수익률 오버레이 비교 기능은
              Phase 2에서 제공됩니다.
            </p>
          </div>
          <Badge variant="muted">Phase 2</Badge>
        </div>
      </div>
    </section>
  );
}
