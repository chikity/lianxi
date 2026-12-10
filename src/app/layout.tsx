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
  colorScheme: "light",
  themeColor: "#43243f",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${breeSerif.variable} ${nunitoSans.variable} ${shantellSans.variable}`}
    >
      <body className="min-h-screen bg-butter font-sans text-plum antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
