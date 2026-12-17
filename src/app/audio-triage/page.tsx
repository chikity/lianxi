import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { TriageTable } from "@/components/audio-triage/triage-table";
import { isAuthError, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Audio triage — Lianxi",
};

export default async function AudioTriagePage() {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) redirect("/login?next=%2Faudio-triage");
    throw error;
  }

  return (
    <div className="min-h-screen">
      <AppHeader action="signOut" />
      <TriageTable />
    </div>
  );
}
