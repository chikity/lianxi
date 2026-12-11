import type { Metadata, Viewport } from "next";
import {
  Bree_Serif,
  Nunito_Sans,
  Shantell_Sans,
} from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const breeSerif = Bree_Serif({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-bree-serif",
});

const nunitoSans = Nunito_Sans({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-nunito-sans",
});

const shantellSans = Shantell_Sans({
  weight: ["500", "600"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-shantell-sans",
});

export const metadata: Metadata = {
  title: {
    default: "Lianxi 练习 — Your Chinese study club",
    template: "%s · Lianxi 练习",
  },
  description:
    "A friendly place for small, focused rounds of Chinese word and character practice.",
  manifest: "/manifest.webmanifest",
  applicationName: "Lianxi",
  icons: {
    icon: "/icons/icon-192.svg",
    apple: "/icons/icon-192.svg",
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1d587" },
    { media: "(prefers-color-scheme: dark)", color: "#221a14" },
  ],
};

const themeInitScript = `(function(){try{var m=document.cookie.match(/(?:^|; )lianxi_theme=([^;]+)/);var t=m?decodeURIComponent(m[1]):"system";if(t!=="light"&&t!=="dark"&&t!=="system")t="system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${breeSerif.variable} ${nunitoSans.variable} ${shantellSans.variable}`}
      // The pre-paint theme script below legitimately mutates this element's
      // class + inline color-scheme before hydration — the canonical
      // suppressHydrationWarning escape (see next-themes' pattern).
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-butter pb-[calc(5rem_+_env(safe-area-inset-bottom))] font-sans text-plum antialiased sm:pb-0 print:pb-0">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
