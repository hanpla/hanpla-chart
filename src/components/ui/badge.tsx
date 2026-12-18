import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium tracking-wide leading-none transition-colors duration-150",
  {
    variants: {
      variant: {
        default:
          "bg-terminal-elevated text-terminal-secondary border border-terminal-border",
        up: "bg-up-subtle text-up border border-up/30",
        down: "bg-down-subtle text-down border border-down/30",
        warning:
          "bg-accent-subtle text-accent border border-accent-border",
        muted:
          "bg-terminal-surface text-terminal-secondary border border-terminal-border",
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
