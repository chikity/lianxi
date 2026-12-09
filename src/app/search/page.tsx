"use client";

import { AppHeader } from "@/components/app-header";
import { SearchExperience } from "@/components/search/search-experience";

export default function SearchPage() {
  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />
      <SearchExperience />
    </div>
  );
}
