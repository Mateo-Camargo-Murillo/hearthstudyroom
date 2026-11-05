import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Create account", description: "Create a Hearth account with email and password." };

export default function SignupPage() {
  return <Suspense><SignupForm /></Suspense>;
}
