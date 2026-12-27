"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  return (
    <AuthShell title="Welcome back" subtitle="The room keeps your place once you are signed in.">
      {params.get("notice") === "verify" && (
        <p className="mb-4 rounded-2xl border border-border bg-accent/40 px-4 py-3 text-sm leading-6">
          If your email is verified, log in to open Hearth. If it is not verified yet, open the link in your email first.{" "}
          <Link className="underline" href={`/verify-email?next=${encodeURIComponent(next)}`}>Resend verification email</Link>
        </p>
      )}
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = { ...Object.fromEntries(new FormData(event.currentTarget)), next };
          const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          const payload = (await response.json()) as { message?: string; error?: string };
          if (!response.ok) {
            if (payload.error === "unverified") {
              router.push(`/verify-email?next=${encodeURIComponent(next)}`);
              return;
            }
            toast(payload.message ?? "That did not work.");
            return;
          }
          router.push(next);
        }}
      >
        <Field name="email" label="Email" type="email" />
        <Field name="password" label="Password" type="password" />
        <Button className="h-11" type="submit">Log in</Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground"><Link className="underline" href="/forgot-password">Forgot password</Link> · <Link className="underline" href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></p>
    </AuthShell>
  );
}

export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  return (
    <AuthShell title="Create an account" subtitle="Free rooms stay free. An account keeps tasks, settings, and a subscription on any device.">
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = { ...Object.fromEntries(new FormData(event.currentTarget)), next };
          const response = await fetch("/api/auth/signup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          const payload = (await response.json()) as { message?: string; previewCode?: string | null; needsVerification?: boolean };
          if (!response.ok) {
            toast(payload.message ?? "The account could not be created.");
            return;
          }
          if (payload.needsVerification !== false) {
            try {
              sessionStorage.setItem("hearth.verify.cooldown", String(Date.now() + 60_000));
            } catch {
              // The server still enforces the resend cooldown.
            }
            router.replace(`/verify-email?next=${encodeURIComponent(next)}`);
            router.refresh();
            return;
          }
          toast("Account created.");
          router.push(next);
        }}
      >
        <Field name="displayName" label="Display name" />
        <Field name="email" label="Email" type="email" />
        <Field name="password" label="Password" type="password" />
        <Button className="h-11" type="submit">Create account</Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">Already have one? <Link className="underline" href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></p>
      <p className="mt-2 text-sm text-muted-foreground"><Link className="underline" href="/study">Study without an account</Link></p>
    </AuthShell>
  );
}

export function ForgotForm() {
  const [note, setNote] = useState<string | null>(null);
  return (
    <AuthShell title="Reset a password" subtitle="We answer the same way whether or not the email is registered.">
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = Object.fromEntries(new FormData(event.currentTarget));
          const response = await fetch("/api/auth/forgot", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          const payload = (await response.json()) as { message?: string; previewCode?: string | null; previewNote?: string | null };
          if (!response.ok) toast(payload.message ?? "The reset could not be started.");
          else {
            toast("If an account exists, a reset is ready.");
            setNote(payload.previewNote ?? "Check your email for the reset link.");
          }
        }}
      >
        <Field name="email" label="Email" type="email" />
        <Button className="h-11" type="submit">Send reset</Button>
      </form>
      {note && <p className="mt-4 text-sm text-muted-foreground">{note}</p>}
      <p className="mt-4 text-sm"><Link className="underline" href="/reset-password">Choose a new password</Link></p>
    </AuthShell>
  );
}

export function ResetForm() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<"supabase" | "database" | null>(null);
  useEffect(() => {
    void fetch("/api/me")
      .then((response) => response.json())
      .then((payload: { authMode?: "supabase" | "database" }) => setAuthMode(payload.authMode ?? "database"))
      .catch(() => setAuthMode("database"));
  }, []);
  const supabaseReset = authMode === "supabase";
  return (
    <AuthShell
      title="Choose a new password"
      subtitle={supabaseReset ? "Open the reset link from your email, then choose a new password." : "With Supabase, open the email link first so this page has a session. In local preview, enter the email and code."}
    >
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = Object.fromEntries(new FormData(event.currentTarget));
          const response = await fetch("/api/auth/reset", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          const payload = (await response.json()) as { message?: string };
          if (!response.ok) toast(payload.message ?? "The password was not changed.");
          else {
            toast("Password updated. Log in with the new one.");
            router.push("/login");
          }
        }}
      >
        {!supabaseReset && <Field name="email" label="Email" type="email" />}
        {!supabaseReset && <Field name="code" label="Reset code" />}
        <Field name="password" label="New password" type="password" />
        <Button className="h-11" type="submit">Update password</Button>
      </form>
    </AuthShell>
  );
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main id="main" className="mx-auto max-w-md px-4 py-14">
      <h1 className="font-heading text-4xl">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </main>
  );
}

function Field({ name, label, type = "text" }: { name: string; label: string; type?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required className="h-10" autoComplete={name === "password" ? "current-password" : name} />
    </div>
  );
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/study";
  return value;
}
