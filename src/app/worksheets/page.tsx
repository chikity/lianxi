import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";
import { WorksheetBuilder } from "@/components/worksheets/worksheet-builder";

export const metadata: Metadata = {
  title: "Worksheets — Lianxi",
};

export default function WorksheetsPage() {
  return (
    <div className="min-h-screen overflow-hidden print:min-h-0 print:overflow-visible">
      <style>{`
        @media print {
          html, body {
            background: #fff !important;
            background-image: none !important;
          }
        }
      `}</style>
      <div className="print:hidden">
        <AppHeader action="signOut" />
      </div>
      <WorksheetBuilder />
    </div>
  );
}
