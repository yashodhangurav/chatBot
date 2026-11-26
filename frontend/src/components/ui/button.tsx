import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "yindra-press yindra-focus inline-flex items-center justify-center whitespace-nowrap rounded-[14px] text-sm font-medium disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "glass-surface-subtle text-[var(--text-primary)] hover:bg-[var(--glass-hover)]",
        primary:
          "bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-[var(--shadow-glass-pill)] hover:bg-[var(--accent-primary-hover)]",
        destructive:
          "bg-[var(--danger)] text-white shadow-[var(--shadow-glass-pill)] hover:bg-[var(--danger-hover)]",
        outline:
          "border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] shadow-[var(--glass-highlight-inset)] hover:bg-[var(--glass-hover)]",
        secondary:
          "bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-active)]",
        ghost:
          "text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)]",
        link: "text-[var(--text-primary)] underline underline-offset-4 hover:opacity-80",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-[12px] px-3 text-xs",
        lg: "h-10 rounded-[16px] px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
