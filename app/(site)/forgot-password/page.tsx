import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Forgot password", description: "Request a Hearth password reset." };

export default function ForgotPage() {
  return <ForgotForm />;
}
