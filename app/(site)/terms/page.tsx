import type { Metadata } from "next";
import { DraftNotice } from "@/components/marketing/draft-notice";

export const metadata: Metadata = { title: "Terms of service", description: "Draft terms of service for Hearth." };

export default function TermsPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <DraftNotice />
      <h1 className="mt-6 font-heading text-5xl">Terms of service</h1>
      <div className="mt-6 space-y-4 text-sm leading-7 text-muted-foreground">
        <p>Hearth is a study room you can use as a guest or with an account. The free rooms are offered as they are. Premium is a recurring subscription billed by Stripe in Canadian dollars.</p>
        <p>You are responsible for the account and for the tasks and notes you store. Do not use the service to break the law or to interfere with other people.</p>
        <p>We may suspend access if the service is abused. Replace this draft with the warranty, liability, and governing-law terms your counsel recommends. Nothing here is a promise that those terms are complete.</p>
        <p>Ambient sound is synthesized in the browser. Room scenes are original illustrations. Replace either before launch if you license recordings or artwork.</p>
      </div>
    </main>
  );
}
