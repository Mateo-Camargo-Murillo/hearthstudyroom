import type { Metadata } from "next";
import { ResetForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Reset password", description: "Choose a new Hearth password." };

export default function ResetPage() {
  return <ResetForm />;
}
