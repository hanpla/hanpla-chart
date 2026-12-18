export function AppFooter() {
  return (
    <footer className="border-t border-terminal-border bg-terminal-surface">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-1 px-3 py-2.5 text-[11px] text-terminal-secondary sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p>
          본 서비스의 시세 및 지표는 참고용이며 지연 또는 오차가 발생할 수 있고
          투자 권유가 아닙니다.
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-terminal-secondary">
          HANPLA CHART · MULTI-ASSET TERMINAL
        </p>
      </div>
    </footer>
  );
}
