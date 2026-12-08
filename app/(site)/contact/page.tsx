import type { Metadata } from "next";
import { ContactForm } from "@/components/marketing/contact-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Hearth about the product, billing, or your account.",
};

export default function ContactPage() {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-12">
      <h1 className="font-heading text-5xl">Contact</h1>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        Send a note about the product, billing, or an account deletion you could not finish from the account page.
        You can also email{" "}
        <a className="underline" href="mailto:camrodcanadiancorp@gmail.com">camrodcanadiancorp@gmail.com</a>.
      </p>
      <ContactForm />
    </main>
  );
}
