import type { Metadata } from "next";
import { AccountPanel } from "@/components/account/account-panel";

export const metadata: Metadata = {
  title: "Account",
  description: "Profile, email verification, and Stripe subscription management for Hearth.",
};

export default function AccountPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-heading text-5xl">Account</h1>
      <div className="mt-8">
        <AccountPanel />
      </div>
    </main>
  );
}
