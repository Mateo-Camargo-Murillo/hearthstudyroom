import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-muted-foreground md:grid-cols-3">
        <div>
          <p className="font-heading text-xl text-foreground">Hearth</p>
          <p className="mt-2 max-w-xs">A quiet room for deep work. Questions: <a className="underline" href="mailto:camrodcanadiancorp@gmail.com">camrodcanadiancorp@gmail.com</a>.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/pricing">Pricing</Link>
          <Link href="/study">Enter the study room</Link>
          <Link href="/contact">Contact</Link>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms of service</Link>
          <Link href="/subscription-policy">Subscription and cancellation</Link>
        </div>
      </div>
    </footer>
  );
}
