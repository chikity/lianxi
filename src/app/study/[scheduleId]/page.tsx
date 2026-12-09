import { AppHeader } from "@/components/app-header";
import { StudySession } from "@/components/study/study-session";

interface StudyPageProps {
  params: Promise<{ scheduleId: string }>;
}

export default async function StudyPage({ params }: StudyPageProps) {
  const { scheduleId } = await params;

  return (
    <div className="min-h-screen">
      <AppHeader action="signOut" />
      <StudySession scheduleId={scheduleId} />
    </div>
  );
}
