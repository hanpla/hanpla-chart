export function AppFooter() {
  return (
    <footer className="border-t border-terminal-border bg-terminal-panel/60">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-1 px-4 py-3 text-[11px] text-terminal-secondary sm:flex-row sm:items-center sm:justify-between">
        <p>
          본 서비스의 시세 및 지표는 참고용이며 지연 또는 오차가 발생할 수 있고
          투자 권유가 아닙니다.
        </p>
        <p className="tabular-nums text-terminal-secondary">
          Hanpla Chart · Multi-Asset Real-Time Terminal
        </p>
      </div>
    </footer>
  );
}
