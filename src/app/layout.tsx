import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Lianxi 练习 — Calm Chinese practice",
    template: "%s · Lianxi 练习",
  },
  description:
    "A calm, focused place to practice Chinese words and characters with thoughtful review.",
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#fafaf9",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 font-sans text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
