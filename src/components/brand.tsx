interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandMark({ size = "md", className = "" }: BrandMarkProps) {
  const sizes = {
    sm: "size-10 text-[22px]",
    md: "size-13 text-[28px]",
    lg: "size-18 text-4xl",
  };

  return (
    <span
      aria-hidden="true"
      lang="zh-CN"
      className={`inline-flex shrink-0 -rotate-6 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-tangerine pb-0.5 font-hanzi font-bold text-cream shadow-[2px_3px_0_var(--plum)] ${sizes[size]} ${className}`}
    >
      练
    </span>
  );
}

export function BrandLockup() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark size="sm" />
      <span className="leading-none">
        <span className="block font-display text-[25px] font-normal tracking-tight text-plum">
          Lianxi
        </span>
        <span
          aria-hidden="true"
          className="mt-1 hidden font-note text-[9px] font-semibold tracking-[0.06em] text-plum min-[380px]:block"
        >
          YOUR STUDY CLUB · 练习
        </span>
      </span>
    </span>
  );
}
