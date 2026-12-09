import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";

export function buttonStyles(
  variant: ButtonVariant = "primary",
  className = "",
): string {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-emerald-800 text-white shadow-sm shadow-emerald-900/15 hover:bg-emerald-900",
    secondary:
      "border border-stone-300 bg-white text-stone-800 shadow-sm shadow-stone-900/5 hover:border-stone-400 hover:bg-stone-50",
    ghost: "text-stone-600 hover:bg-stone-200/60 hover:text-stone-950",
  };

  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`;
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
