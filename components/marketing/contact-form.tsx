"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  return (
    <form
      className="mt-6 grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        const response = await fetch("/api/contact", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const payload = (await response.json()) as { message?: string };
        if (!response.ok) toast(payload.message ?? "The note could not be saved.");
        else setSent(true);
      }}
    >
      <div className="grid gap-1.5"><Label htmlFor="name">Name</Label><Input id="name" name="name" required className="h-10" /></div>
      <div className="grid gap-1.5"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required className="h-10" /></div>
      <div className="grid gap-1.5"><Label htmlFor="message">Message</Label><Textarea id="message" name="message" required rows={6} /></div>
      <Button className="h-11" type="submit">Send</Button>
      {sent && <p className="text-sm">Saved. If this is still a draft deployment, check the contact_messages table rather than an inbox.</p>}
    </form>
  );
}
