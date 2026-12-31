"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FALLBACK_ERROR = "The note could not be sent. Try again, or email hearthstudyroom@gmail.com.";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-6 grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError(null);
        setSent(false);
        const form = event.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        try {
          const response = await fetch("/api/contact", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          const payload = (await response.json().catch(() => null)) as { message?: string } | null;
          if (!response.ok) {
            setError(payload?.message ?? FALLBACK_ERROR);
            return;
          }
          setSent(true);
          form.reset();
        } catch {
          setError(FALLBACK_ERROR);
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="sr-only" aria-hidden="true">
        <Label htmlFor="company">Company</Label>
        <Input id="company" name="company" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid gap-1.5"><Label htmlFor="name">Name</Label><Input id="name" name="name" required maxLength={40} className="h-10" /></div>
      <div className="grid gap-1.5"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required maxLength={160} className="h-10" /></div>
      <div className="grid gap-1.5"><Label htmlFor="message">Message</Label><Textarea id="message" name="message" required maxLength={2000} rows={6} /></div>
      <Button className="h-11" type="submit" disabled={pending}>{pending ? "Sending…" : "Send"}</Button>
      {error && <p className="text-sm" role="alert">{error}</p>}
      {sent && <p className="text-sm" role="status">Message sent. We will reply at the email you entered.</p>}
    </form>
  );
}
