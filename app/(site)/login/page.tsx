import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Log in", description: "Log in to Hearth to sync your study room." };

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
