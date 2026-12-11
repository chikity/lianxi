import Link from "next/link";
import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { BrandMark } from "@/components/brand";
import { buttonStyles } from "@/components/button";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import { getCurrentUser } from "@/lib/auth";

const principles = [
  "Recall before reveal",
  "Reviews, right on time",
  "Words + hanzi, side by side",
];

export default async function Home() {
  // Signed-in visitors skip the marketing page entirely — home IS the
  // dashboard for them (renshuu does the same). No re-login prompt.
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signIn" />

      <main className="relative mx-auto max-w-6xl px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-18">
        <span
          aria-hidden="true"
          className="absolute -right-8 top-16 -z-10 font-display text-[16rem] leading-none text-tangerine/10"
        >
          ✳
        </span>

        <div className="grid items-center gap-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-20">
          <section className="animate-rise-in max-w-2xl">
            <div className="inline-flex -rotate-2 items-center gap-3 rounded-[10px_14px_9px_12px] border-2 border-plum bg-pistachio px-3 py-2 shadow-[3px_3px_0_var(--plum)]">
              <BrandMark size="sm" />
              <span className="pr-1 font-note text-xs font-semibold">
                A SMALL DAILY PRACTICE
              </span>
            </div>

            <h1 className="relative mt-8 w-max max-w-full font-display text-[4.4rem] font-normal leading-[0.88] tracking-[-0.04em] text-plum sm:text-[6rem]">
              <span lang="zh-CN" className="block font-hanzi text-[0.76em] font-medium">
                练习
              </span>
              <span className="relative mt-3 block">
                Lianxi
                <span
                  aria-hidden="true"
                  className="absolute right-1 -bottom-3 left-2 h-3 -rotate-1 rounded-[50%] border-t-4 border-tangerine"
                />
              </span>
            </h1>

            <p className="mt-10 max-w-xl text-pretty text-lg font-semibold leading-8 text-plum-soft sm:text-xl">
              A friendly place for small, focused rounds of Chinese practice.
              Words, characters, and reviews that come back at just the right time.
            </p>

            <div className="mt-9 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <Link
                href="/login"
                className={buttonStyles("accent", "group w-full px-7 text-base sm:w-auto")}
              >
                Sign in
                <ArrowRightIcon className="size-5 transition-transform duration-150 group-hover:translate-x-1" />
              </Link>
              <p className="max-w-[15rem] text-sm font-semibold leading-6 text-plum-soft">
                Just your email. No password to remember.
              </p>
            </div>

            <ul className="mt-12 flex flex-wrap gap-3">
              {principles.map((principle, index) => (
                <li
                  key={principle}
                  className={`flex items-center gap-2 rounded-[9px_12px_8px_11px] border-2 border-plum px-3 py-2 text-xs font-extrabold text-plum shadow-[2px_3px_0_var(--plum)] ${
                    index === 1 ? "rotate-1 bg-lilac" : "-rotate-1 bg-cream"
                  }`}
                >
                  <CheckIcon className="size-4 shrink-0" />
                  {principle}
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-label="A preview of recall-first study"
            className="animate-rise-in-delay relative mx-auto w-full max-w-md lg:mx-0 lg:ml-auto"
          >
            <div
              aria-hidden="true"
              className="absolute -inset-4 -z-10 rotate-3 rounded-[24px_34px_20px_30px] border-2 border-plum bg-lilac"
            />
            <span
              aria-hidden="true"
              className="absolute -right-3 -top-8 z-10 rotate-12 font-display text-6xl text-tangerine"
            >
              ✳
            </span>

            <div className="relative rotate-1 rounded-[28px_18px_26px_17px] border-2 border-plum bg-cream p-6 shadow-[7px_8px_0_var(--plum)] sm:p-8">
              <span className="absolute -top-4 right-8 rotate-4 rounded-[50%] border-2 border-plum bg-pistachio px-4 py-2 font-note text-[11px] font-semibold">
                brain first, answers later
              </span>

              <p className="font-note text-xs font-semibold">TODAY’S PRACTICE SLIP</p>
              <div className="py-12 text-center sm:py-14">
                <p className="font-display text-[23px] leading-7">What does this mean?</p>
                <p
                  lang="zh-CN"
                  className="mt-7 font-hanzi text-[5.5rem] font-medium leading-none text-plum"
                >
                  进步
                </p>
              </div>

              <div className="rounded-[12px_16px_11px_15px] border-2 border-dashed border-plum/40 bg-butter-light/55 px-5 py-5 text-center">
                <p className="text-sm font-bold leading-6 text-plum-soft">
                  Let your memory go first. The answer can wait a moment.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 text-xs font-extrabold text-plum">
                <span className="inline-flex items-center gap-2">
                  <span className="size-2 rounded-full bg-tangerine" />
                  Answer hidden
                </span>
                <span>One at a time</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="mx-auto max-w-6xl -rotate-1 px-5 pb-9 text-left font-note text-sm font-medium text-plum sm:px-8 lg:text-right">
        A few minutes absolutely counts.
      </footer>
    </div>
  );
}
