import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export type SkeletonProps = ComponentProps<"div">;

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-[2px] bg-terminal-elevated/90",
        className,
      )}
      {...props}
    />
  );
}
