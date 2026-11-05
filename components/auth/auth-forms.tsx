"use client";

import { useState } from "react";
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
      <form className="grid gap-3" onSubmit={(event) => void submit(event, "/api/auth/login", router, next)}>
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
  const [preview, setPreview] = useState<string | null>(null);
  return (
    <AuthShell title="Create an account" subtitle="Free rooms stay free. An account keeps tasks, settings, and a subscription on any device.">
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = Object.fromEntries(new FormData(event.currentTarget));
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
          if (payload.previewCode) setPreview(payload.previewCode);
          toast(payload.needsVerification ? "Account created. Verify your email before subscribing." : "Account created.");
          if (!payload.previewCode) router.push(next);
        }}
      >
        <Field name="displayName" label="Display name" />
        <Field name="email" label="Email" type="email" />
        <Field name="password" label="Password" type="password" />
        <Button className="h-11" type="submit">Create account</Button>
      </form>
      {preview && (
        <p className="mt-4 rounded-2xl bg-accent/50 p-3 text-sm">
          Local preview verification code: <strong>{preview}</strong>. No email server is connected, so it is shown once here. Enter it on the account page. With Supabase, this code is emailed and is not shown.
        </p>
      )}
      {preview && <Button className="mt-3" variant="outline" onClick={() => router.push("/account")}>Go to account</Button>}
      <p className="mt-4 text-sm text-muted-foreground">Already have one? <Link className="underline" href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></p>
    </AuthShell>
  );
}

export function ForgotForm() {
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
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
            setCode(payload.previewCode ?? null);
            setNote(payload.previewNote ?? "Check your email for the reset link.");
          }
        }}
      >
        <Field name="email" label="Email" type="email" />
        <Button className="h-11" type="submit">Send reset</Button>
      </form>
      {note && <p className="mt-4 text-sm text-muted-foreground">{note}</p>}
      {code && <p className="mt-2 text-sm">Reset code: <strong>{code}</strong>. Use it on the reset page. This only appears without Supabase.</p>}
      <p className="mt-4 text-sm"><Link className="underline" href="/reset-password">Enter a reset code</Link></p>
    </AuthShell>
  );
}

export function ResetForm() {
  const router = useRouter();
  return (
    <AuthShell title="Choose a new password" subtitle="With Supabase, open the email link first so this page has a session. In local preview, enter the email and code.">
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
        <Field name="email" label="Email" type="email" />
        <Field name="code" label="Reset code" />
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

async function submit(event: React.FormEvent<HTMLFormElement>, url: string, router: ReturnType<typeof useRouter>, next: string) {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(event.currentTarget));
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as { message?: string };
  if (!response.ok) toast(payload.message ?? "That did not work.");
  else router.push(next);
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/study";
  return value;
}
