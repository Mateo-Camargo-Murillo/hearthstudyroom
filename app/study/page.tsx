import type { Metadata } from "next";
import { StudyApp } from "@/components/study/study-app";

export const metadata: Metadata = {
  title: "Study room",
  description: "Sit down in a Hearth study room. Choose the weather, start a timestamp timer, and keep a short list on the desk.",
};

export default function StudyPage() {
  return (
    <main id="main">
      <StudyApp />
    </main>
  );
}
