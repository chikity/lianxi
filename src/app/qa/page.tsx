import type { Metadata } from "next";

import { QaBoard } from "@/components/qa/qa-board";

export const metadata: Metadata = {
  title: "Manual QA — Lianxi",
};

export default function QaPage() {
  return <QaBoard />;
}
