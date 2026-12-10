import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";
import { StudypadExperience } from "@/components/studypad/studypad-experience";

export const metadata: Metadata = {
  title: "Studypad — Lianxi",
};

export default function StudypadPage() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <StudypadExperience />
    </div>
  );
}
