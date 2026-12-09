"use client";

import { AppHeader } from "@/components/app-header";
import { WelcomeWizard } from "@/components/welcome/welcome-wizard";

export default function WelcomePage() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <WelcomeWizard />
    </div>
  );
}
