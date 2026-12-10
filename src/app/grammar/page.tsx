import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";
import { GrammarIndex } from "@/components/grammar/grammar-index";

export const metadata: Metadata = {
  title: "Grammar — Lianxi",
  description: "Grammar points drawn from the Lianxi sentence bank.",
};

export default function GrammarPage() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <GrammarIndex />
    </div>
  );
}
