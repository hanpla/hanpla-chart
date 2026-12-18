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
        "flex flex-col items-center justify-center rounded-sm border border-terminal-border bg-terminal-panel px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-3 inline-flex text-terminal-secondary/80"
        >
          {icon}
        </div>
      ) : null}
      <h2 className="text-sm font-medium tracking-tight text-terminal-primary">
        {title}
      </h2>
      {description ? (
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-terminal-secondary">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
