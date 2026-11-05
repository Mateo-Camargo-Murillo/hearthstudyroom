import Stripe from "stripe";
import { findUserIdByCustomer, getStripeCustomer, saveStripeCustomer, saveSubscription, setInvoiceStatusBySubscription } from "@/lib/data";
import { stripeConfigured, stripeSecret } from "@/lib/env";
import { customerIdFrom, recordFromSubscription, type StripeSubscriptionLike } from "@/lib/stripe/record";
import type { Viewer } from "@/lib/types";

let stripeClient: Stripe | null = null;

export function getStripe() {
  const key = stripeSecret();
  if (!key) return null;
  stripeClient ??= new Stripe(key);
  return stripeClient;
}

export function priceIdFor(interval: "month" | "year") {
  if (interval === "month") return process.env.STRIPE_PRICE_MONTHLY?.trim() || null;
  return process.env.STRIPE_PRICE_YEARLY?.trim() || null;
}

export async function getOrCreateCustomer(viewer: Viewer) {
  const stripe = getStripe();
  if (!stripe) throw new Error("stripe_unconfigured");
  const existing = await getStripeCustomer(viewer.id);
  if (existing) return existing;
  const created = await stripe.customers.create(
    {
      email: viewer.email,
      name: viewer.displayName || undefined,
      metadata: { userId: viewer.id },
    },
    { idempotencyKey: `hearth_customer_${viewer.id}` },
  );
  await saveStripeCustomer(viewer.id, created.id);
  return created.id;
}

export async function createCheckout(viewer: Viewer, interval: "month" | "year", origin: string) {
  if (!stripeConfigured()) return { error: "unconfigured" as const };
  const stripe = getStripe();
  const price = priceIdFor(interval);
  if (!stripe || !price) return { error: "unconfigured" as const };
  const customer = await getOrCreateCustomer(viewer);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: viewer.id,
    line_items: [{ price, quantity: 1 }],
    success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing?checkout=cancel`,
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    metadata: { userId: viewer.id },
    subscription_data: { metadata: { userId: viewer.id } },
  });
  if (!session.url) return { error: "no_url" as const };
  return { url: session.url };
}

export async function createPortal(viewer: Viewer, origin: string) {
  const stripe = getStripe();
  if (!stripe) return { error: "unconfigured" as const };
  const customer = await getStripeCustomer(viewer.id);
  if (!customer) return { error: "no_customer" as const };
  const session = await stripe.billingPortal.sessions.create({
    customer,
    return_url: `${origin}/account`,
  });
  return { url: session.url };
}

export async function syncCustomerSubscriptions(userId: string) {
  const stripe = getStripe();
  if (!stripe) return { synced: false as const };
  const customer = await getStripeCustomer(userId);
  if (!customer) return { synced: false as const };
  const list = await stripe.subscriptions.list({ customer, status: "all", limit: 10 });
  const ranked = [...list.data].sort((a, b) => scoreStatus(b.status) - scoreStatus(a.status));
  const current = ranked[0];
  if (!current) return { synced: true as const };
  await saveSubscription(userId, recordFromSubscription(current as StripeSubscriptionLike));
  return { synced: true as const };
}

function scoreStatus(status: string) {
  if (status === "active" || status === "trialing") return 5;
  if (status === "past_due") return 4;
  if (status === "canceled") return 2;
  return 1;
}

export async function applySubscription(
  subscription: StripeSubscriptionLike,
  options?: { ended?: boolean; hintedUserId?: string | null; invoiceStatus?: string | null },
) {
  const hinted = options?.hintedUserId || subscription.metadata?.userId || null;
  const customerId = customerIdFrom(subscription.customer);
  const userId = hinted || (customerId ? await findUserIdByCustomer(customerId) : null);
  if (!userId) return { applied: false as const };
  if (customerId) await saveStripeCustomer(userId, customerId);
  await saveSubscription(userId, recordFromSubscription(subscription, { ended: options?.ended, invoiceStatus: options?.invoiceStatus }));
  return { applied: true as const };
}

export async function markInvoice(subscriptionId: string | null, status: "paid" | "failed") {
  if (!subscriptionId) return;
  await setInvoiceStatusBySubscription(subscriptionId, status);
}

export async function cancelStripeCustomer(userId: string) {
  const stripe = getStripe();
  const customer = await getStripeCustomer(userId);
  if (!stripe || !customer) return;
  const subscriptions = await stripe.subscriptions.list({ customer, status: "all", limit: 20 });
  for (const subscription of subscriptions.data) {
    if (subscription.status === "canceled" || subscription.status === "incomplete_expired") continue;
    await stripe.subscriptions.cancel(subscription.id);
  }
  await stripe.customers.del(customer);
}
