import type { SubscriptionRecord } from "@/lib/types";

export type StripeSubscriptionLike = {
  id: string;
  status: string;
  cancel_at_period_end?: boolean;
  metadata?: Record<string, string> | null;
  customer?: string | { id: string } | null;
  items?: {
    data?: Array<{
      current_period_end?: number;
      price?: {
        id?: string;
        recurring?: { interval?: string | null } | null;
      } | null;
    }>;
  } | null;
};

export function periodEndFromSubscription(subscription: StripeSubscriptionLike) {
  const unix = subscription.items?.data?.[0]?.current_period_end;
  if (typeof unix !== "number") return null;
  return new Date(unix * 1000).toISOString();
}

export function priceFromSubscription(subscription: StripeSubscriptionLike) {
  return subscription.items?.data?.[0]?.price?.id ?? null;
}

export function intervalFromSubscription(subscription: StripeSubscriptionLike): "month" | "year" | null {
  const interval = subscription.items?.data?.[0]?.price?.recurring?.interval;
  if (interval === "month" || interval === "year") return interval;
  const priceId = priceFromSubscription(subscription);
  if (priceId && priceId === process.env.STRIPE_PRICE_MONTHLY) return "month";
  if (priceId && priceId === process.env.STRIPE_PRICE_YEARLY) return "year";
  return null;
}

export function customerIdFrom(value: StripeSubscriptionLike["customer"]) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

export function recordFromSubscription(
  subscription: StripeSubscriptionLike,
  options?: { ended?: boolean; now?: Date; invoiceStatus?: string | null },
): SubscriptionRecord {
  const now = options?.now ?? new Date();
  if (options?.ended) {
    return {
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceFromSubscription(subscription),
      status: "canceled",
      currentPeriodEnd: now.toISOString(),
      cancelAtPeriodEnd: false,
      planInterval: intervalFromSubscription(subscription),
      latestInvoiceStatus: options.invoiceStatus ?? null,
    };
  }
  return {
    stripeSubscriptionId: subscription.id,
    stripePriceId: priceFromSubscription(subscription),
    status: subscription.status,
    currentPeriodEnd: periodEndFromSubscription(subscription),
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
    planInterval: intervalFromSubscription(subscription),
    latestInvoiceStatus: options?.invoiceStatus ?? null,
  };
}
