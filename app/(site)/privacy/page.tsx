import type { Metadata } from "next";
import { DraftNotice } from "@/components/marketing/draft-notice";

export const metadata: Metadata = { title: "Privacy policy", description: "Draft privacy policy for Hearth." };

export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <DraftNotice />
      <h1 className="mt-6 font-heading text-5xl">Privacy policy</h1>
      <div className="mt-6 space-y-4 text-sm leading-7 text-muted-foreground">
        <p>Hearth stores the account details you give us, study sessions, tasks, preferences, and subscription status. Guest data stays in your browser until you create an account.</p>
        <p>Passwords for the built-in database are hashed. When Supabase is connected, Supabase Auth stores credentials. Card numbers are handled by Stripe and are not written to the Hearth database.</p>
        <p>We use account data to run the study room, show your own statistics, and keep Premium in step with Stripe. We do not sell personal information in this draft.</p>
        <p>You can ask for account deletion from the account page. That removes the Hearth profile and asks Stripe to cancel an open subscription. Replace this paragraph with the retention and request process you actually operate.</p>
        <p>Contact details belong on the contact page once you choose a public address. Add your legal name, country, and any required disclosures before launch.</p>
      </div>
    </main>
  );
}
