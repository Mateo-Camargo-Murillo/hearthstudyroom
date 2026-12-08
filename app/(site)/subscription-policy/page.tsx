import type { Metadata } from "next";
import { DraftNotice } from "@/components/marketing/draft-notice";

export const metadata: Metadata = { title: "Subscription and cancellation", description: "Draft subscription and cancellation policy for Hearth Premium." };

export default function SubscriptionPolicyPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <DraftNotice />
      <h1 className="mt-6 font-heading text-5xl">Subscription and cancellation</h1>
      <div className="mt-6 space-y-4 text-sm leading-7 text-muted-foreground">
        <p>Premium is offered at $4.99 USD per month or $39.99 USD per year. The charge recurs until you cancel. Taxes may be added by Stripe if you enable them.</p>
        <p>Checkout and card handling are hosted by Stripe. Hearth stores a customer id and the subscription status Stripe reports. A successful return from checkout does not, by itself, turn Premium on. A verified webhook, or a signed-in refresh that reads the subscription from Stripe, does.</p>
        <p>You can cancel from the billing portal on the account page. If you cancel and the paid period has not ended, Premium stays available until that date, then turns off. Deleting a Hearth account asks Stripe to cancel the subscription immediately.</p>
        <p>If a renewal payment fails, Stripe retries according to its settings. Hearth keeps Premium through the end of the current period while the subscription is past due, and removes it when access has expired.</p>
        <p>Add your refund practice, cooling-off rights, and business address before taking real payments. This draft is not tax, consumer, or payments advice.</p>
      </div>
    </main>
  );
}
