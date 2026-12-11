"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { ScriptToggle } from "@/components/script-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

const FOCUSABLE =
  'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function SettingsMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => buttonRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    panelRef.current?.focus();

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        close(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [close, open]);

  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;

    const focusable = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!focusable || focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Display settings"
        aria-expanded={open}
        aria-controls="display-settings-menu"
        title="Display settings"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex size-10 items-center justify-center rounded-[10px_13px_9px_12px] border-2 border-plum bg-cream text-base text-plum shadow-[2px_2px_0_var(--plum)] transition-transform duration-150 hover:-translate-y-px"
      >
        <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 20 20">
          <path d="M3 5.5h4m4 0h6M3 14.5h8m4 0h2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
          <circle cx="9" cy="5.5" r="2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="13" cy="14.5" r="2" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>

      {open ? (
        <div
          ref={panelRef}
          id="display-settings-menu"
          role="dialog"
          aria-label="Display settings"
          tabIndex={-1}
          onKeyDown={handlePanelKeyDown}
          className="absolute right-0 top-[calc(100%+0.55rem)] z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-[16px_20px_14px_18px] border-2 border-plum bg-cream p-4 text-plum shadow-[5px_6px_0_var(--plum)] outline-none"
        >
          <span aria-hidden="true" className="absolute -top-2.5 right-8 h-5 w-16 rotate-2 border-x border-plum/10 bg-butter-light/85" />
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-xl font-normal text-plum">
              Display settings
            </p>
            <button
              type="button"
              onClick={() => close(true)}
              className="min-h-9 rounded-md px-3 py-1.5 text-xs font-extrabold text-plum underline decoration-tangerine decoration-2 underline-offset-4 hover:bg-butter-light"
            >
              Done
            </button>
          </div>

          <section
            aria-label="Characters"
            className="mt-3 rounded-[10px_13px_9px_12px] border-2 border-plum/25 bg-cream-light/70 p-3 shadow-[1px_2px_0_var(--plum)]"
          >
            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
              Characters
            </p>
            <ScriptToggle />
          </section>

          <section
            aria-label="Theme"
            className="mt-3 rounded-[10px_13px_9px_12px] border-2 border-plum/25 bg-cream-light/70 p-3 shadow-[1px_2px_0_var(--plum)]"
          >
            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
              Theme
            </p>
            <ThemeToggle showLabels />
          </section>
        </div>
      ) : null}
    </div>
  );
}
