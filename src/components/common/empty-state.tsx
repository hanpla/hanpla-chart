import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type EmptyStateProps = {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-terminal-border bg-terminal-panel/60 px-6 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-terminal-border bg-terminal-elevated text-terminal-secondary"
        >
          {icon}
        </div>
      ) : null}
      <h2 className="text-sm font-semibold text-terminal-primary">{title}</h2>
      {description ? (
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-terminal-secondary">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
