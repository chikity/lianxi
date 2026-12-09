import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { BrandMark } from "@/components/brand";
import { buttonStyles } from "@/components/button";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";

const principles = ["Recall first", "Thoughtful review", "Words and hanzi"];

export default function Home() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signIn" />

      <main className="relative mx-auto max-w-6xl px-5 pb-16 pt-14 sm:px-8 sm:pb-24 sm:pt-20 lg:pt-24">
        <div
          aria-hidden="true"
          className="absolute -right-48 top-8 -z-10 size-[32rem] rounded-full border border-emerald-900/5"
        />
        <div
          aria-hidden="true"
          className="absolute -right-32 top-24 -z-10 size-[24rem] rounded-full border border-emerald-900/5"
        />

        <div className="grid items-center gap-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20">
          <section className="animate-rise-in max-w-2xl">
            <div className="mb-7 flex items-center gap-3">
              <BrandMark size="lg" />
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-800">
                Chinese, at your own pace
              </p>
            </div>

            <h1 className="text-balance font-display text-5xl font-semibold leading-[1.05] tracking-[-0.035em] text-stone-950 sm:text-7xl">
              <span lang="zh-CN" className="font-hanzi text-emerald-800">
                练习
              </span>{" "}
              Lianxi
            </h1>

            <p className="mt-7 max-w-xl text-pretty text-lg leading-8 text-stone-600 sm:text-xl">
              A calm place to learn Chinese, one well-timed review at a time.
            </p>

            <div className="mt-9 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <Link
                href="/login"
                className={buttonStyles("primary", "group w-full px-6 sm:w-auto")}
              >
                Sign in
                <ArrowRightIcon className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <p className="text-sm leading-6 text-stone-500">
                Just your email. No password to remember.
              </p>
            </div>

            <ul className="mt-12 flex flex-wrap gap-x-6 gap-y-3 border-t border-stone-200/90 pt-6 text-sm text-stone-600">
              {principles.map((principle) => (
                <li key={principle} className="flex items-center gap-2">
                  <span className="text-emerald-700">
                    <CheckIcon className="size-4" />
                  </span>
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
              className="absolute -inset-5 -z-10 rotate-2 rounded-[2rem] bg-emerald-100/55"
            />
            <div className="rounded-[1.75rem] border border-white/90 bg-white/95 p-6 shadow-[0_24px_70px_-28px_rgba(68,64,60,0.38)] sm:p-8">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
                  A moment of recall
                </p>
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-500">
                  Meaning
                </span>
              </div>

              <div className="py-12 text-center sm:py-14">
                <p className="text-sm text-stone-500">What does this mean?</p>
                <p
                  lang="zh-CN"
                  className="mt-5 font-hanzi text-6xl font-medium tracking-wide text-stone-900"
                >
                  进步
                </p>
              </div>

              <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/80 px-5 py-5 text-center">
                <p className="text-sm leading-6 text-stone-600">
                  Bring the meaning to mind before checking the answer.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between text-xs text-stone-500">
                <span className="inline-flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-emerald-600" />
                  Answer hidden
                </span>
                <span>One question at a time</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-8 text-xs text-stone-500 sm:px-8">
        Built for steady, focused practice.
      </footer>
    </div>
  );
}
