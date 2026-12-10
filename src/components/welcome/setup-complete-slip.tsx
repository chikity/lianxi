export function SetupCompleteSlip({ message }: { message: string }) {
  return (
    <section
      role="status"
      aria-live="polite"
      className="animate-rise-in mx-auto max-w-xl -rotate-1 rounded-[18px_24px_16px_22px] border-2 border-plum bg-pistachio p-7 text-center shadow-[5px_6px_0_var(--plum)] sm:p-9"
    >
      <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-cream font-display text-3xl text-tangerine shadow-[2px_3px_0_var(--plum)]">
        ✓
      </span>
      <p className="mt-5 font-note text-xs font-semibold text-plum">YOUR STUDY DESK IS READY</p>
      <h2 className="mt-2 font-display text-3xl font-normal leading-tight text-plum">{message}</h2>
      <p className="mt-3 text-sm font-semibold text-plum-soft">Opening your study stack…</p>
    </section>
  );
}
