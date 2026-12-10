import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";
import { StatsExperience } from "@/components/stats/stats-experience";

export const metadata: Metadata = {
  title: "Stats — Lianxi",
};

export default function StatsPage() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <StatsExperience />
    </div>
  );
}
