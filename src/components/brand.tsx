interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandMark({ size = "md", className = "" }: BrandMarkProps) {
  const sizes = {
    sm: "size-8 text-base",
    md: "size-11 text-xl",
    lg: "size-16 text-3xl",
  };

  return (
    <span
      aria-hidden="true"
      lang="zh-CN"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-emerald-950/15 bg-emerald-800 pb-0.5 font-hanzi font-medium text-stone-50 shadow-[inset_0_0_0_3px_rgba(255,255,255,0.09),0_5px_14px_rgba(6,78,59,0.14)] ${sizes[size]} ${className}`}
    >
      练
    </span>
  );
}

export function BrandLockup() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark size="sm" />
      <span className="font-display text-xl font-semibold tracking-tight text-stone-950">
        Lianxi
      </span>
      <span
        aria-hidden="true"
        lang="zh-CN"
        className="hidden border-l border-stone-300 pl-2.5 font-hanzi text-sm text-stone-500 min-[380px]:inline"
      >
        练习
      </span>
    </span>
  );
}
