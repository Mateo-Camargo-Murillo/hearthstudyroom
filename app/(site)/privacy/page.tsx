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
          When you create an account, Supabase Auth stores your email address and a password hash.
          Hearth stores the display name you choose, plus your study sessions, tasks, preferences, goals, subscription status, and notebook pages, so they can follow you across devices.
        </p>
        <p>
          Guest notes, study plans, and reflections stay in your browser. After you sign in, those pages can be copied once into your account.
          Writing new Premium notes is saved with the account. Free accounts can still read pages that were already saved.
        </p>
        <p>
          If you use Hearth as a guest, your tasks, preferences, study sessions, and notes stay in this browser until you create an account.
          Creating an account can move guest tasks into your account. Guest notebook pages stay in the browser until you sign in on that same browser.
        </p>
        <p>
          The contact form stores the name, email, and message you send so we can reply. A copy of that message is emailed to hearthstudyroom@gmail.com through Resend.
        </p>
        <p>
          To slow down abuse, Hearth keeps a short-lived count for sign-in, sign-up, password reset, and contact requests.
          That count is keyed by the request and the network address that sent it. It is not a study record.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Passwords and payments</h2>
        <p>
          Supabase Auth stores account passwords as hashes. Hearth never stores passwords in plain text, and it does not keep a separate password copy.
        </p>
        <p>
          Payments for Premium are handled by Stripe. Card numbers stay with Stripe and are never stored by Hearth.
          Hearth keeps the Stripe customer and subscription status needed to turn Premium on or off.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">How we use your information</h2>
        <p>
          We use account data to run the study room, show you your own progress, remember your settings, send account email, and keep Premium in sync with Stripe.
          We do not sell personal information.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Services we use</h2>
        <p>
          Supabase provides accounts and stores study data. Supabase Auth sends verification and password-reset email through Resend.
          Stripe handles Premium payments and the billing portal. The public website is served by Netlify.
        </p>
        <p>
          A signed-in session uses cookies so the site can recognize your account. Those cookies are not used for advertising.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">How long we keep data</h2>
        <p>
          We keep your account data while your account exists. When you delete your account, we remove your Hearth profile and the study data tied to it, including notebook pages saved with the account.
          Guest notebook pages that still live only in your browser are removed when you clear site data in that browser.
          Contact messages stay until we no longer need them to reply.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Deleting your account</h2>
        <p>
          You can delete your account from the account page. That asks Stripe to cancel any open Premium subscription, removes the Stripe customer record we hold, and deletes your Hearth account and related study data.
          If you cannot finish that from the account page, email{" "}
          <a className="underline" href="mailto:hearthstudyroom@gmail.com">hearthstudyroom@gmail.com</a>
          {" "}and ask us to delete the account.
        </p>

        <h2 className="pt-2 font-heading text-2xl text-foreground">Contact</h2>
        <p>
          Questions about privacy:{" "}
          <a className="underline" href="mailto:hearthstudyroom@gmail.com">hearthstudyroom@gmail.com</a>.
        </p>
        <p className="pt-4 text-xs tracking-wide">Last updated: December 23, 2026</p>
      </div>
    </main>
  );
}
