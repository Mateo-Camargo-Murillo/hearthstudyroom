"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function CheckoutSuccessPage() {
  const [status, setStatus] = useState<"pending" | "active" | "waiting">("pending");

  useEffect(() => {
    let stopped = false;
    let tries = 0;
    const tick = async () => {
      tries += 1;
      await fetch("/api/stripe/sync", { method: "POST" }).catch(() => undefined);
      const me = await fetch("/api/me").then((response) => response.json()).catch(() => null) as { entitlement?: { premium: boolean } } | null;
      if (stopped) return;
      if (me?.entitlement?.premium) {
        setStatus("active");
        return;
      }
      if (tries >= 8) {
        setStatus("waiting");
        return;
      }
      window.setTimeout(() => void tick(), 2000);
    };
    void tick();
    return () => {
      stopped = true;
    };
  }, []);

  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-heading text-5xl">Payment received</h1>
      {status === "pending" && <p className="mt-4 text-muted-foreground">Stripe has the payment. Hearth is waiting for the subscription to be confirmed. This page does not unlock Premium by itself.</p>}
      {status === "active" && <p className="mt-4">Premium is on. The extra rooms are open.</p>}
      {status === "waiting" && <p className="mt-4 text-muted-foreground">The webhook has not finished yet. Refresh the account page in a minute. Access turns on only after Stripe’s subscription is stored.</p>}
      <div className="mt-6 flex gap-2">
        <Button className="h-11" asChild><Link href="/study">Back to the room</Link></Button>
        <Button variant="outline" className="h-11" asChild><Link href="/account">Account</Link></Button>
      </div>
    </main>
  );
}
