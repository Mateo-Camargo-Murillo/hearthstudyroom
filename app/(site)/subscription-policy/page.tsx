import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Subscription and cancellation",
  description: "How Hearth Premium billing, cancellation, and refunds work.",
};

export default function SubscriptionPolicyPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-5xl">Subscription and cancellation</h1>
      <div className="mt-6 space-y-4 text-sm leading-7 text-muted-foreground">
        <p>
          This page explains Premium pricing, payments, cancellation, and refunds.
          Questions:{" "}
          <a className="underline" href="mailto:camrodcanadiancorp@gmail.com">camrodcanadiancorp@gmail.com</a>.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Pricing</h2>
        <p>
          Premium is $4.99 USD per month or $39.99 USD per year, billed through Stripe.
          The charge renews automatically until you cancel. Prices include applicable taxes.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">When Premium turns on</h2>
        <p>
          After you subscribe, Premium turns on as soon as your payment is confirmed.
          If it doesn’t appear within a few minutes, contact us.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Payments</h2>
        <p>
          Card details are handled by Stripe and never stored by Hearth.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Cancelling</h2>
        <p>
          You can cancel any time from the billing portal on the{" "}
          <Link className="underline" href="/account">account</Link> page.
          Premium stays active until the end of the paid period, then turns off.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Failed payments</h2>
        <p>
          If a renewal fails, Stripe retries a few times. Premium stays active until the period ends.
          If payment still fails, Premium turns off.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Deleting your account</h2>
        <p>
          Deleting an account cancels the subscription immediately, and no further charges are made.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Refunds</h2>
        <p>
          Payments are non-refundable, but you can cancel any time to avoid future charges.
        </p>

        <p className="pt-4 text-xs tracking-wide">Last updated: December 8, 2026</p>
      </div>
    </main>
  );
}
