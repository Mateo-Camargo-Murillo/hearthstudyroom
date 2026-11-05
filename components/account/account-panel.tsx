"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Entitlement, Viewer } from "@/lib/types";

type Me = {
  authMode: "supabase" | "database";
  billingConfigured: boolean;
  user: Viewer | null;
  entitlement: Entitlement;
};

export function AccountPanel() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const response = await fetch("/api/me");
    if (!response.ok) {
      setError("The account could not be loaded.");
      return;
    }
    const next = (await response.json()) as Me;
    setMe(next);
    setName(next.user?.displayName ?? "");
  }

  useEffect(() => {
    void refresh();
  }, []);

  if (error) return <p>{error}</p>;
  if (!me) return <p className="text-muted-foreground">Opening the account…</p>;
  if (!me.user) {
    return (
      <div className="rounded-3xl border border-border bg-card p-6">
        <h2 className="font-heading text-3xl">You are visiting as a guest.</h2>
        <p className="mt-2 text-muted-foreground">Create an account when you want the room to follow you to another device.</p>
        <Button className="mt-5 h-11" onClick={() => router.push("/signup?next=/account")}>Create an account</Button>
      </div>
    );
  }

  const end = me.entitlement.currentPeriodEnd ? new Date(me.entitlement.currentPeriodEnd).toLocaleDateString(undefined, { dateStyle: "long" }) : null;

  return (
    <div className="grid gap-4">
      {me.authMode === "database" && (
        <p className="rounded-2xl border border-border bg-accent/40 px-4 py-3 text-sm">
          This copy is using Hearth’s built-in database, not Supabase. Accounts work here, and they move to Supabase when those credentials are added. Email codes are shown on screen because no mail provider is connected.
        </p>
      )}
      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="font-heading text-3xl">Profile</h2>
        <p className="mt-1 text-sm text-muted-foreground">{me.user.email}</p>
        <label className="mt-4 block text-sm" htmlFor="display-name">Display name
          <Input id="display-name" name="displayName" className="mt-1 h-10 max-w-sm" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <Button className="mt-3" onClick={() => void saveName(name)}>Save name</Button>
        <p className="mt-4 text-sm">{me.user.emailVerified ? "Email verified." : "Email not verified yet."}</p>
        {!me.user.emailVerified && me.authMode === "database" && (
          <div className="mt-3 flex max-w-sm flex-col gap-2">
            <Input id="verification-code" name="code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Verification code" aria-label="Verification code" />
            <div className="flex gap-2">
              <Button onClick={() => void confirmCode(code, refresh)}>Verify</Button>
              <Button variant="outline" onClick={() => void resend(setPreviewCode)}>Send a new code</Button>
            </div>
            {previewCode && <p className="text-sm">Local preview code: {previewCode}. With Supabase this is emailed instead.</p>}
          </div>
        )}
        {!me.user.emailVerified && me.authMode === "supabase" && (
          <Button className="mt-3" variant="outline" onClick={() => void resend(() => toast("Check your email for the verification link."))}>Resend verification email</Button>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="font-heading text-3xl">Subscription</h2>
        <p className="mt-2 text-sm">Status · {labelStatus(me.entitlement)}</p>
        {me.entitlement.planInterval && <p className="text-sm">Plan · {me.entitlement.planInterval === "year" ? "Yearly" : "Monthly"} Premium</p>}
        {end && <p className="text-sm">Current period ends · {end}</p>}
        {me.entitlement.cancelAtPeriodEnd && <p className="text-sm">Cancellation is scheduled. Premium stays on until the period ends.</p>}
        {me.entitlement.latestInvoiceStatus === "failed" && (
          <p className="mt-2 text-sm">The last payment failed. Update the card in the billing portal. Premium remains until {end ?? "the period ends"} while Stripe retries.</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => void portal()}>Manage subscription</Button>
          <Button variant="outline" onClick={() => void sync(refresh)}>Refresh from Stripe</Button>
        </div>
        {!me.billingConfigured && <p className="mt-3 text-xs text-muted-foreground">Stripe keys are not set, so the portal cannot open yet.</p>}
      </section>

      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="font-heading text-3xl">Leave</h2>
        <div className="mt-3 flex gap-2">
          <Button variant="outline" onClick={() => void logout(router)}>Log out</Button>
        </div>
        <div className="mt-6">
          <p className="text-sm text-muted-foreground">Deleting the account removes your study data. An open Stripe subscription is cancelled first. This cannot be undone from Hearth.</p>
          <Input id="delete-confirm" name="confirm" className="mt-3 h-10 max-w-sm" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder='Type "delete"' aria-label="Confirm deletion" />
          <Button className="mt-3" variant="destructive" onClick={() => void remove(confirm, router)}>Delete account</Button>
        </div>
      </section>
    </div>
  );
}

function labelStatus(entitlement: Entitlement) {
  if (entitlement.status === "none") return "No subscription";
  if (entitlement.premium && entitlement.cancelAtPeriodEnd) return "Premium, ending at the period close";
  if (entitlement.premium && entitlement.status === "past_due") return "Premium, payment past due";
  if (entitlement.premium) return "Premium active";
  return entitlement.status;
}

async function saveName(displayName: string) {
  const response = await fetch("/api/account", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ displayName }),
  });
  const payload = (await response.json()) as { message?: string };
  toast(response.ok ? "Name saved." : payload.message ?? "The name could not be saved.");
}

async function confirmCode(code: string, refresh: () => Promise<void>) {
  const response = await fetch("/api/auth/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const payload = (await response.json()) as { message?: string };
  if (!response.ok) toast(payload.message ?? "That code did not work.");
  else {
    toast("Email verified.");
    await refresh();
  }
}

async function resend(onCode: (code: string) => void) {
  const response = await fetch("/api/auth/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "resend" }),
  });
  const payload = (await response.json()) as { message?: string; previewCode?: string | null };
  if (!response.ok) toast(payload.message ?? "A new code could not be sent.");
  else if (payload.previewCode) onCode(payload.previewCode);
  else onCode("");
}

async function portal() {
  const response = await fetch("/api/stripe/portal", { method: "POST" });
  const payload = (await response.json()) as { url?: string; message?: string };
  if (!response.ok || !payload.url) toast(payload.message ?? "The billing portal could not be opened.");
  else window.location.href = payload.url;
}

async function sync(refresh: () => Promise<void>) {
  const response = await fetch("/api/stripe/sync", { method: "POST" });
  const payload = (await response.json()) as { message?: string };
  if (!response.ok) toast(payload.message ?? "Stripe could not be refreshed.");
  else {
    toast("Billing status refreshed from Stripe.");
    await refresh();
  }
}

async function logout(router: ReturnType<typeof useRouter>) {
  await fetch("/api/auth/logout", { method: "POST" });
  router.push("/");
  router.refresh();
}

async function remove(confirm: string, router: ReturnType<typeof useRouter>) {
  const response = await fetch("/api/account", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirm }),
  });
  const payload = (await response.json()) as { message?: string };
  if (!response.ok) toast(payload.message ?? "The account could not be deleted.");
  else {
    toast("The account has been deleted.");
    router.push("/");
    router.refresh();
  }
}
