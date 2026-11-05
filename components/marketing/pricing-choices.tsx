"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PLANS } from "@/lib/pricing";

export function PricingChoices({ highlight }: { highlight?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"month" | "year" | null>(null);

  async function subscribe(interval: "month" | "year") {
    setPending(interval);
    const me = await fetch("/api/me").then((response) => response.json()) as { user: { emailVerified: boolean } | null };
    if (!me.user) {
      router.push(`/signup?next=${encodeURIComponent(`/pricing?plan=${interval}`)}`);
      return;
    }
    if (!me.user.emailVerified) {
      toast("Verify your email before subscribing.");
      router.push("/account");
      return;
    }
    const response = await fetch("/api/stripe/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ interval }),
    });
    const payload = (await response.json()) as { url?: string; message?: string };
    if (!response.ok || !payload.url) {
      toast(payload.message ?? "Checkout could not be opened.");
      setPending(null);
      return;
    }
    window.location.href = payload.url;
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(["year", "month"] as const).map((key) => (
        <article key={key} className={`rounded-3xl border p-6 ${highlight === key ? "border-primary shadow-lg" : "border-border"}`}>
          <p className="text-sm tracking-[0.16em] text-muted-foreground uppercase">{key === "year" ? "Yearly" : "Monthly"}</p>
          <p className="mt-3 font-heading text-4xl">{PLANS[key].amount}</p>
          <p className="text-muted-foreground">{PLANS[key].cadence}, CAD</p>
          <p className="mt-4 text-sm leading-6">{PLANS[key].detail}</p>
          <Button className="mt-6 h-11 w-full" disabled={pending != null} onClick={() => void subscribe(key)}>
            {pending === key ? "Opening Stripe…" : `Choose ${key === "year" ? "yearly" : "monthly"}`}
          </Button>
        </article>
      ))}
    </div>
  );
}
