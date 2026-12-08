import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Hearth collects, uses, and deletes your information.",
};

export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-5xl">Privacy policy</h1>
      <div className="mt-6 space-y-4 text-sm leading-7 text-muted-foreground">
        <p>
          Hearth is a virtual study room. This page explains what information we keep, why we keep it, and how you can remove it.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">What we collect</h2>
        <p>
          When you create an account, we store your email address, a hashed password, and the display name you choose.
          With an account we also store your study sessions, tasks, preferences, goals, and subscription status.
        </p>
        <p>
          Notes, study plans, and reflections stay in your browser. We do not upload notebook pages to our servers.
        </p>
        <p>
          If you use Hearth as a guest, your tasks, preferences, study sessions, and notes stay in this browser until you create an account.
          Creating an account can move guest tasks into your account; notebook pages stay local to the browser.
        </p>
        <p>
          The contact form stores the name, email, and message you send so we can reply.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Passwords and payments</h2>
        <p>
          Passwords are hashed with scrypt before they are saved. We never store passwords in plain text.
        </p>
        <p>
          Payments for Premium are handled by Stripe. Card numbers stay with Stripe and are never stored by Hearth.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">How we use your information</h2>
        <p>
          We use account data to run the study room, show you your own progress, remember your settings, and keep Premium in sync with Stripe.
          We do not sell personal information.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Services we use</h2>
        <p>
          Hearth uses Stripe for payments, a Postgres database that belongs to the app for account and study data, and Cursor hosting to serve the website.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">How long we keep data</h2>
        <p>
          We keep your account data while your account exists. When you delete your account, we remove your Hearth profile and the study data tied to it.
          Notebook pages that live only in your browser are not on our servers; clearing site data in the browser removes them there.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Deleting your account</h2>
        <p>
          You can delete your account from the account page. That asks Stripe to cancel any open Premium subscription, removes the Stripe customer record we hold, and deletes your Hearth account and related study data.
          If you cannot finish that from the account page, email{" "}
          <a className="underline" href="mailto:camrodcanadiancorp@gmail.com">camrodcanadiancorp@gmail.com</a>
          {" "}and ask us to delete the account.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Contact</h2>
        <p>
          Questions about privacy:{" "}
          <a className="underline" href="mailto:camrodcanadiancorp@gmail.com">camrodcanadiancorp@gmail.com</a>.
        </p>
        <p>Operated by Mateo Camargo-Murillo, Canada.</p>

        <p className="pt-4 text-xs tracking-wide">Last updated: December 8, 2026</p>
      </div>
    </main>
  );
}
