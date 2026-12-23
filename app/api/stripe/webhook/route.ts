import Stripe from "stripe";
import { applySubscription, getStripe, markInvoice } from "@/lib/billing";
import { markStripeEventProcessed, saveStripeCustomer, stripeEventProcessed } from "@/lib/data";
import { productionStoreReady } from "@/lib/env";
import { bad, json } from "@/lib/http";
import type { StripeSubscriptionLike } from "@/lib/stripe/record";

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) return bad("unconfigured", "Stripe webhooks are not configured.", 503);
  if (!productionStoreReady()) return bad("unconfigured", "Billing needs the production database before a payment can be stored.", 503);
  const signature = request.headers.get("stripe-signature");
  if (!signature) return bad("invalid", "Missing Stripe signature.", 400);
  const payload = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return bad("invalid", "Stripe signature could not be verified.", 400);
  }

  if (await stripeEventProcessed(event.id)) return json({ received: true, duplicate: true });

  try {
    await dispatch(stripe, event);
    await markStripeEventProcessed(event.id, event.type);
  } catch {
    console.error("stripe_webhook_failed", event.type);
    return bad("error", "The webhook could not be applied.", 500);
  }
  return json({ received: true });
}

async function dispatch(stripe: Stripe, event: Stripe.Event) {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode !== "subscription") return;
    const userId = session.client_reference_id || session.metadata?.userId || null;
    const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;
    const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null;
    if (userId && customerId) await saveStripeCustomer(userId, customerId);
    if (subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await applySubscription(subscription as unknown as StripeSubscriptionLike, { hintedUserId: userId });
    }
    return;
  }

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated") {
    await applySubscription(event.data.object as unknown as StripeSubscriptionLike);
    return;
  }

  if (event.type === "customer.subscription.deleted") {
    await applySubscription(event.data.object as unknown as StripeSubscriptionLike, { ended: true });
    return;
  }

  if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const parent = invoice.parent?.subscription_details?.subscription;
    const subscriptionId = typeof parent === "string" ? parent : parent?.id ?? null;
    const status = event.type === "invoice.paid" ? "paid" : "failed";
    if (subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await applySubscription(subscription as unknown as StripeSubscriptionLike, { invoiceStatus: status });
      await markInvoice(subscriptionId, status);
    }
  }
}
