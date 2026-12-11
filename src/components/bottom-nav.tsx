"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/dashboard",
    label: "Home",
    icon: (
      <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 20 20">
        <path d="M3.5 9 10 3.5 16.5 9v7.5h-5v-4h-3v4h-5V9Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/search",
    label: "Search",
    icon: (
      <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 20 20">
        <circle cx="8.5" cy="8.5" r="5" stroke="currentColor" strokeWidth="1.7" />
        <path d="m12.5 12.5 4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/grammar",
    label: "Grammar",
    icon: (
      <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 20 20">
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H9v12H5.5A1.5 1.5 0 0 0 4 17.5v-12Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
        <path d="M16 5.5A1.5 1.5 0 0 0 14.5 4H11v12h3.5A1.5 1.5 0 0 1 16 17.5v-12Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/analyzer",
    label: "Analyzer",
    icon: (
      <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 20 20">
        <path d="M4 3.5h8l4 4v9H4v-13Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
        <path d="M6.5 8.5h7M6.5 12h5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/stats",
    label: "Stats",
    icon: (
      <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 20 20">
        <path d="M4 16V9M8.5 16V5M13 16v-4M17.5 16V7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
      </svg>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile primary"
      data-mobile-tabbar=""
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-plum/75 bg-cream/95 shadow-[0_-2px_0_rgba(67,36,63,0.06)] backdrop-blur-md sm:hidden print:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1">
        {TABS.map((tab) => {
          const active =
            pathname === tab.href || pathname.startsWith(`${tab.href}/`);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-label={tab.label}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[3.6rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px_13px_9px_12px] px-1 py-2 text-[9px] font-extrabold transition-colors ${
                active
                  ? "text-tangerine"
                  : "text-plum-soft hover:bg-butter-light/70 hover:text-plum"
              }`}
            >
              <span className="relative">
                {tab.icon}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute -right-2 -top-1 size-1.5 rounded-full bg-tangerine ring-1 ring-cream"
                  />
                ) : null}
              </span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
