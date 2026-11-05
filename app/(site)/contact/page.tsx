import type { Metadata } from "next";
import { ContactForm } from "@/components/marketing/contact-form";
import { DraftNotice } from "@/components/marketing/draft-notice";

export const metadata: Metadata = { title: "Contact", description: "Contact Hearth. This draft form stores a message for the operator." };

export default function ContactPage() {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-12">
      <DraftNotice />
      <h1 className="mt-6 font-heading text-5xl">Contact</h1>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        Send a note about the product, billing, or an account deletion you could not finish from the account page. Messages are stored for the operator. This form does not send email by itself, and the public contact address still needs to be chosen before launch.
      </p>
      <ContactForm />
    </main>
  );
}
