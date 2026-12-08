import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of service",
  description: "Terms of service for Hearth, the virtual study room.",
};

export default function TermsPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-5xl">Terms of service</h1>
      <div className="mt-6 space-y-4 text-sm leading-7 text-muted-foreground">
        <p>
          These terms explain how you may use Hearth. By using the site you agree to them.
          Questions:{" "}
          <a className="underline" href="mailto:camrodcanadiancorp@gmail.com">camrodcanadiancorp@gmail.com</a>.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">What Hearth is</h2>
        <p>
          Hearth is a virtual study room. You can use it as a guest in this browser, or with an account so your study data follows you.
          Room scenes are original illustrations.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Accounts</h2>
        <p>
          You are responsible for your account and login, and for the tasks and notes you store.
          When you create an account you must provide a valid email address you control.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Acceptable use</h2>
        <p>
          Do not use Hearth to break the law, to abuse the product, or to interfere with the service or with other users.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Premium subscription</h2>
        <p>
          Premium is a recurring subscription billed through Stripe in United States dollars (USD) at the current price shown on the{" "}
          <Link className="underline" href="/pricing">Pricing</Link> page.
          You can cancel at any time. After you cancel, Premium stays available until the end of the billing period you already paid for.
          Refund details are on the{" "}
          <Link className="underline" href="/subscription-policy">Subscription and cancellation</Link> page.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Your content</h2>
        <p>
          You own the tasks and notes you create. We only store them as needed to run the service for you.
          Notebook pages that stay in your browser are not uploaded to our servers.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Availability</h2>
        <p>
          Hearth is provided “as is.” We do not guarantee that it will always be available or free of errors.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Limitation of liability</h2>
        <p>
          To the extent permitted by law, we are not liable for indirect damages or for lost data.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Suspension</h2>
        <p>
          We may suspend or end access if the service is abused.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Changes</h2>
        <p>
          We may update these terms. Continued use of Hearth after a change means you accept the updated terms.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Governing law</h2>
        <p>
          These terms are governed by the laws of Ontario, Canada.
        </p>

        <p>
          Operated by Mateo Camargo-Murillo, Canada.
        </p>

        <p className="pt-4 text-xs tracking-wide">Last updated: December 8, 2026</p>
      </div>
    </main>
  );
}
