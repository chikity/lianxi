import type { Metadata } from "next";

import { AnalyzerExperience } from "@/components/analyzer/analyzer-experience";
import { AppHeader } from "@/components/app-header";

export const metadata: Metadata = {
  title: "Text analyzer — Lianxi",
};

export default function AnalyzerPage() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <AnalyzerExperience />
    </div>
  );
}
