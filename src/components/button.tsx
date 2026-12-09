import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "accent" | "ghost";

export function buttonStyles(
  variant: ButtonVariant = "primary",
  className = "",
): string {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "border-plum bg-plum text-cream shadow-[3px_4px_0_var(--tangerine)] hover:bg-plum-soft",
    secondary:
      "border-plum bg-cream text-plum shadow-[3px_4px_0_var(--plum)] hover:bg-butter-light",
    accent:
      "border-plum bg-tangerine text-plum shadow-[3px_4px_0_var(--plum)] hover:bg-pink",
    ghost:
      "border-transparent bg-transparent text-plum shadow-none hover:bg-cream/60",
  };

  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-[13px_16px_12px_15px] border-2 px-5 py-2.5 text-sm font-extrabold transition-[transform,box-shadow,background-color] duration-150 hover:-translate-y-px active:translate-x-[2px] active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-55 disabled:transform-none ${variants[variant]} ${className}`;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function Button({
  className = "",
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonStyles(variant, className)}
      {...props}
    />
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}
