import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium leading-none transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-terminal-elevated text-terminal-secondary border border-terminal-border",
        up: "bg-up-subtle text-up border border-up/30",
        down: "bg-down-subtle text-down border border-down/30",
        warning:
          "bg-amber-500/15 text-amber-400 border border-amber-500/30",
        muted:
          "bg-terminal-panel text-terminal-secondary border border-terminal-border",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, className }))} {...props} />
  );
}
