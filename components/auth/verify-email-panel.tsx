"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/verify-constants";

const COOLDOWN_KEY = "hearth.verify.cooldown";

export function VerifyEmailPanel({
  email,
  next,
  notice,
  canVerify,
  preview,
  previewToken,
}: {
  email: string;
  next: string;
  notice: string | null;
  canVerify: boolean;
  preview: boolean;
  previewToken: string | null;
}) {
  const router = useRouter();
  const [currentEmail, setCurrentEmail] = useState(email);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState<"resend" | "change" | "verify" | null>(null);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    setCurrentEmail(email);
  }, [email]);

  useEffect(() => {
    const stored = Number(sessionStorage.getItem(COOLDOWN_KEY) ?? "0");
    const left = Math.ceil((stored - Date.now()) / 1000);
    if (left > 0) setCooldown(left);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!canVerify) return;
    const timer = window.setInterval(() => {
      void fetch("/api/me")
        .then((response) => response.json())
        .then((payload: { user?: { email?: string; emailVerified?: boolean } | null }) => {
          const user = payload.user;
          if (user?.emailVerified && currentEmail && user.email?.toLowerCase() === currentEmail.toLowerCase()) {
            router.replace(next);
            router.refresh();
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [canVerify, currentEmail, next, router]);

  async function verifyPreview() {
    if (!previewToken || busy) return;
    setBusy("verify");
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "confirm", code: previewToken }),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string; next?: string };
      if (!response.ok) {
        toast(payload.message ?? "Your email could not be verified.");
        return;
      }
      sessionStorage.removeItem(COOLDOWN_KEY);
      router.replace(payload.next ?? next);
      router.refresh();
    } catch {
      toast("Your email could not be verified. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function startCooldown(seconds: number) {
    const wait = Math.max(1, seconds);
    sessionStorage.setItem(COOLDOWN_KEY, String(Date.now() + wait * 1000));
    setCooldown(wait);
  }

  async function resend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cooldown > 0 || busy) return;
    setBusy("resend");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "resend", email: currentEmail || form.get("email") }),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string; retryAfter?: number; email?: string };
      if (payload.email) setCurrentEmail(payload.email);
      if (!response.ok) {
        if (payload.retryAfter) startCooldown(payload.retryAfter);
        toast(payload.message ?? "A new verification email could not be sent.");
        return;
      }
      startCooldown(payload.retryAfter ?? RESEND_COOLDOWN_SECONDS);
      if (preview) {
        router.refresh();
        toast("A new preview verification email is ready.");
      } else {
        toast("Check your email for the verification link.");
      }
    } catch {
      toast("A new verification email could not be sent.");
    } finally {
      setBusy(null);
    }
  }

  async function changeEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy("change");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "change-email",
          email: currentEmail || form.get("currentEmail"),
          nextEmail: form.get("nextEmail"),
          password: form.get("password"),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string; email?: string; signedIn?: boolean; retryAfter?: number };
      if (!response.ok) {
        toast(payload.message ?? "The email could not be updated.");
        return;
      }
      if (payload.signedIn) {
        router.push(next);
        router.refresh();
        return;
      }
      if (payload.email) setCurrentEmail(payload.email);
      setChanging(false);
      startCooldown(payload.retryAfter ?? RESEND_COOLDOWN_SECONDS);
      toast("Verification email sent to the new address.");
      router.refresh();
    } catch {
      toast("The email could not be updated.");
    } finally {
      setBusy(null);
    }
  }

  if (!canVerify) {
    return (
      <main id="main" className="mx-auto max-w-md px-4 py-14">
        <h1 className="font-heading text-4xl">Email verification</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This copy of Hearth does not send verification email. You can keep studying as a guest, or create an account when email sign-in is connected.
        </p>
        <Button className="mt-6 h-11 w-full sm:w-auto" asChild>
          <Link href="/study">Study without an account</Link>
        </Button>
      </main>
    );
  }

  return (
    <main id="main" className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
      <h1 className="font-heading text-4xl leading-tight">Verify your email</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Your account is created, but it is not active yet. Open the link in your email to verify it. Verification turns the account on and lets Hearth save your study progress.
      </p>
      {notice && <p className="mt-4 rounded-2xl border border-border bg-accent/40 px-4 py-3 text-sm leading-6">{notice}</p>}
      <div className="mt-6 rounded-3xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">Verification email</p>
        <p className="mt-1 break-words [overflow-wrap:anywhere] font-medium">{currentEmail || "Enter the email you used to create the account."}</p>
        <form className="mt-4 grid gap-3" onSubmit={(event) => void resend(event)}>
          {!currentEmail && (
            <div className="grid gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" required className="h-10" autoComplete="email" />
            </div>
          )}
          <Button className="h-11 w-full" type="submit" disabled={cooldown > 0 || busy !== null}>
            {cooldown > 0 ? `Resend available in ${cooldown}s` : busy === "resend" ? "Sending…" : "Resend verification email"}
          </Button>
        </form>
      </div>

      {preview && (
        <section aria-label="Preview email" className="mt-4 rounded-3xl border border-border bg-accent/40 p-5">
          <h2 className="font-heading text-xl">Preview email</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {previewToken
              ? "This preview does not send real email. Use the button below to simulate opening the verification link. Your account stays signed out until then."
              : "This preview does not send real email. Log in with your password to return here and get a preview verification email."}
          </p>
          {previewToken ? (
            <Button className="mt-4 h-11 w-full" type="button" onClick={() => void verifyPreview()} disabled={busy !== null}>
              {busy === "verify" ? "Verifying…" : "Verify email in preview"}
            </Button>
          ) : (
            <Button className="mt-4 h-11 w-full" variant="outline" asChild>
              <Link href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
            </Button>
          )}
        </section>
      )}

      <div className="mt-4 rounded-3xl border border-border bg-card p-5">
        {!changing ? (
          <Button className="h-11 w-full" variant="outline" type="button" onClick={() => setChanging(true)}>
            Use a different email
          </Button>
        ) : (
          <form className="grid gap-3" onSubmit={(event) => void changeEmail(event)}>
            <p className="text-sm leading-6 text-muted-foreground">
              Enter the new email and the password for this account. Hearth will send the verification link to the new address.
            </p>
            {!currentEmail && (
              <div className="grid gap-1.5">
                <Label htmlFor="currentEmail">Current email</Label>
                <Input id="currentEmail" name="currentEmail" type="email" required className="h-10" autoComplete="email" />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="nextEmail">New email</Label>
              <Input id="nextEmail" name="nextEmail" type="email" required className="h-10" autoComplete="email" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" required className="h-10" autoComplete="current-password" />
            </div>
            <Button className="h-11 w-full" type="submit" disabled={busy !== null}>
              {busy === "change" ? "Updating…" : "Send link to new email"}
            </Button>
            <Button className="h-11 w-full" variant="ghost" type="button" onClick={() => setChanging(false)}>
              Keep this email
            </Button>
          </form>
        )}
      </div>

      <p className="mt-6 text-sm leading-6 text-muted-foreground">
        Already verified? <Link className="underline" href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
        {" · "}
        <Link className="underline" href="/study">Study without an account</Link>
      </p>
    </main>
  );
}
