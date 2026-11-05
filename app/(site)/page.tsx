import Link from "next/link";
import { Clock, CloudRain, ListChecks, Lock } from "lucide-react";
import { FaqList } from "@/components/marketing/faq-list";
import { PricingChoices } from "@/components/marketing/pricing-choices";
import { RoomScene } from "@/components/study/room-scene";
import { Button } from "@/components/ui/button";
import { COMPARISON } from "@/lib/pricing";

export default function HomePage() {
  return (
    <main id="main">
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
        <div>
          <p className="text-sm tracking-[0.18em] text-sage uppercase">A study room, not a dashboard</p>
          <h1 className="mt-3 font-heading text-5xl leading-[1.05] text-balance md:text-6xl">A quiet room for the work you meant to do.</h1>
          <p className="mt-5 max-w-md text-lg leading-8 text-muted-foreground">
            Hearth is a small place to put your attention: a lamp, weather at the window, a timer that does not lose time when you switch tabs, and a short list of what you came to finish.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button className="h-11 px-5" asChild>
              <Link href="/study">Enter your study room</Link>
            </Button>
            <Button variant="outline" className="h-11" asChild>
              <Link href="/pricing">See Premium</Link>
            </Button>
          </div>
        </div>
        <div className="relative h-[420px] overflow-hidden rounded-[2rem] border border-border shadow-2xl">
          <RoomScene roomId="rainy-library" />
          <div className="glass absolute right-4 bottom-4 left-4 rounded-2xl p-4 text-foreground">
            <p className="text-xs tracking-[0.16em] text-muted-foreground uppercase">Rainy Library</p>
            <p className="font-heading text-3xl">25:00</p>
            <p className="text-sm text-muted-foreground">Focus · rain at the window</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-16 md:grid-cols-4">
        {[
          [CloudRain, "Rooms with weather", "Three free rooms, and eight more when you want a different kind of quiet."],
          [Clock, "A timer that stays honest", "It counts from a timestamp, so a hidden tab does not stretch the minute."],
          [ListChecks, "A short desk list", "Write the next thing, mark it done, and leave the rest of the software outside."],
          [Lock, "Premium when it helps", "A mixer, custom sessions, and a longer record of the hours. The free room stays useful."],
        ].map(([Icon, title, copy]) => (
          <article key={title as string} className="rounded-3xl border border-border bg-card p-5">
            <Icon className="size-5 text-sage" />
            <h2 className="mt-4 font-heading text-2xl">{title as string}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy as string}</p>
          </article>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="font-heading text-4xl">Free, and the reason to stay</h2>
        <div className="mt-6 overflow-hidden rounded-3xl border border-border">
          <div className="grid grid-cols-2 bg-muted/60 text-sm font-medium">
            <p className="px-4 py-3">Free</p>
            <p className="px-4 py-3">Premium</p>
          </div>
          {COMPARISON.map(([free, premium]) => (
            <div key={free} className="grid grid-cols-2 border-t border-border text-sm">
              <p className="px-4 py-3">{free}</p>
              <p className="px-4 py-3">{premium}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16" id="pricing">
        <h2 className="font-heading text-4xl">Simple pricing, in CAD</h2>
        <p className="mt-3 max-w-xl text-muted-foreground">Recurring billing through Stripe. Cancel in the customer portal. If you cancel and still have time left in the period, Premium remains until that date.</p>
        <div className="mt-6">
          <PricingChoices />
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-20">
        <h2 className="font-heading text-4xl">Questions</h2>
        <div className="mt-4">
          <FaqList />
        </div>
      </section>
    </main>
  );
}
