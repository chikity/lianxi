import type { Metadata } from "next";
import Link from "next/link";

import { buttonStyles } from "@/components/button";

export const metadata: Metadata = {
  title: "Offline",
  description: "Lianxi's cached offline shell.",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
      <section className="relative w-full max-w-lg -rotate-[0.4deg] rounded-[26px_18px_28px_16px] border-2 border-plum bg-butter-light px-6 py-10 text-center shadow-[6px_7px_0_var(--plum)] sm:px-10 sm:py-12">
        <span className="inline-flex size-20 -rotate-3 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-butter shadow-[3px_4px_0_var(--plum)]">
          <svg
            viewBox="0 0 512 512"
            aria-hidden="true"
            className="size-14"
            fill="var(--plum)"
          >
            <text
              x="256"
              y="272"
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="250"
              fontWeight="600"
              fontFamily="'Noto Sans SC', 'Source Han Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif"
            >
              练
            </text>
          </svg>
        </span>

        <h1 className="mt-6 font-display text-[2.2rem] font-normal leading-tight tracking-tight text-plum sm:text-4xl">
          You’re offline.
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-base font-semibold leading-7 text-plum-soft">
          Study sync resumes when your connection returns.
        </p>
        <p className="mx-auto mt-3 max-w-sm text-sm font-semibold leading-6 text-plum-soft">
          Piles you&apos;ve opened before can still be studied — answers are
          saved on this device and sync when you reconnect.
        </p>

        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/"
            className={buttonStyles("primary", "w-full sm:w-auto")}
          >
            Try again
          </Link>
          <Link
            href="/dashboard"
            className={buttonStyles("secondary", "w-full sm:w-auto")}
          >
            Go to my study piles
          </Link>
        </div>
      </section>
    </main>
  );
}
