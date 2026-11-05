import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Study time, finished sessions, this week, and the streak you are keeping in Hearth.",
};

export default function DashboardPage() {
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-heading text-5xl">How the hours went</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">A soft count of the focus you finished. Breaks are not added to the total.</p>
      <div className="mt-8">
        <DashboardView />
      </div>
    </main>
  );
}
