import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";
import { GrammarPointDetail } from "@/components/grammar/grammar-point-detail";

export const metadata: Metadata = {
  title: "Grammar point — Lianxi",
};

interface GrammarPointPageProps {
  params: Promise<{ key: string }>;
}

export default async function GrammarPointPage({
  params,
}: GrammarPointPageProps) {
  const { key } = await params;

  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <GrammarPointDetail pointKey={key} />
    </div>
  );
}
