import type { Metadata } from "next";
import Link from "next/link";
import { PricingChoices } from "@/components/marketing/pricing-choices";
import { COMPARISON } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Hearth Premium is $4.99 USD per month or $39.99 USD per year. Cancel anytime. Access lasts until the end of the paid period.",
};

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ plan?: string; checkout?: string }> }) {
  const params = await searchParams;
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm tracking-[0.18em] text-sage uppercase">Premium</p>
      <h1 className="mt-2 font-heading text-5xl">Pay for more weather, not for the basics.</h1>
      <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
        The free rooms, the classic pomodoro, and three sounds stay available. Premium is the rest of the house: more rooms, a mixer, your own timer lengths, and a clearer picture of the hours.
      </p>
      {params.checkout === "cancel" && (
        <p className="mt-6 rounded-2xl border border-border bg-card px-4 py-3 text-sm">Checkout was cancelled. Nothing was charged from this page.</p>
      )}
      <div className="mt-8">
        <PricingChoices highlight={params.plan} />
      </div>
      <div className="mt-10 overflow-hidden rounded-3xl border border-border">
        <div className="grid grid-cols-2 bg-muted/60 text-sm font-medium">
          <p className="px-4 py-3">Free</p>
          <p className="px-4 py-3">Premium</p>
        </div>
        {COMPARISON.map(([free, premium]) => (
          <div key={free} className="grid grid-cols-2 border-t border-border text-sm">
            <p className="px-4 py-3">{free}</p>
            <p className="px-4 py-3">{premium}</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        Prices are in United States dollars (USD) and renew until you cancel. Manage or cancel a subscription from your <Link className="underline" href="/account">account</Link>. Card details stay with Stripe. See the <Link className="underline" href="/subscription-policy">subscription and cancellation</Link> page for more detail.
      </p>
    </main>
  );
}
