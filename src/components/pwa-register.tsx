"use client";

import { useEffect } from "react";

/**
 * Registers the PWA shell service worker in production builds only.
 *
 * - Dev keeps HMR untouched and never caches modules. A service worker left
 *   over from a local production test is unregistered here to avoid stale dev
 *   responses.
 * - `NEXT_PUBLIC_PWA=off` disables registration even in production.
 * - Test the SW with `npm run build && npm run start` (not `next dev`).
 */
export function PwaRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    if (process.env.NODE_ENV !== "production") {
      // Clean up registrations from earlier production smoke tests.
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister())),
        )
        .catch(() => {
          // Dev cleanup is best-effort.
        });
      return;
    }

    if (process.env.NEXT_PUBLIC_PWA === "off") return;

    void navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        // Registration failures (private mode, unsupported browser) must not
        // break the app; the site simply stays online-only.
      });
  }, []);

  return null;
}
