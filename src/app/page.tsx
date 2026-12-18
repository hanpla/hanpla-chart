import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  return (
    <section className="space-y-4">
      <div className="rounded-lg border border-terminal-border bg-terminal-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold text-terminal-primary">
              실시간 멀티-에셋 마켓 대시보드
            </h1>
            <p className="mt-1 text-xs text-terminal-secondary">
              국내·미국 주식, 암호화폐 및 매크로 지표 통합 시세 터미널이
              준비 중입니다.
            </p>
          </div>
          <div className="flex items-center gap-2 tabular-nums">
            <Badge variant="up">▲ +0.00%</Badge>
            <Badge variant="down">▼ -0.00%</Badge>
            <Badge variant="default">Milestone 0 Ready</Badge>
          </div>
        </div>
      </div>
    </section>
  );
}
