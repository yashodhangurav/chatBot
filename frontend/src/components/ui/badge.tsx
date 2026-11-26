import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "yindra-focus inline-flex items-center rounded-[10px] border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)]",
        secondary:
          "border-transparent bg-[var(--bg-secondary)] text-[var(--text-secondary)]",
        destructive:
          "border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]",
        outline:
          "border-[var(--border-subtle)] text-[var(--text-secondary)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
