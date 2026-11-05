import { describe, expect, it } from "vitest";
import { entitlementFromSubscription } from "@/lib/entitlements";
import type { SubscriptionRecord } from "@/lib/types";

const now = new Date("2026-06-01T12:00:00.000Z");

function record(patch: Partial<SubscriptionRecord>): SubscriptionRecord {
  return {
    stripeSubscriptionId: "sub_123",
    stripePriceId: "price_123",
    status: "active",
    currentPeriodEnd: "2026-07-01T12:00:00.000Z",
    cancelAtPeriodEnd: false,
    planInterval: "month",
    latestInvoiceStatus: "paid",
    ...patch,
  };
}

describe("entitlements", () => {
  it("grants premium to an active subscription inside the period", () => {
    expect(entitlementFromSubscription(record({}), now).premium).toBe(true);
  });

  it("keeps premium after cancel until the period ends", () => {
    const access = entitlementFromSubscription(record({ status: "active", cancelAtPeriodEnd: true }), now);
    expect(access.premium).toBe(true);
    const ended = entitlementFromSubscription(
      record({ status: "canceled", cancelAtPeriodEnd: true, currentPeriodEnd: "2026-05-01T12:00:00.000Z" }),
      now,
    );
    expect(ended.premium).toBe(false);
  });

  it("keeps a past-due subscription until the period ends, then removes it", () => {
    expect(entitlementFromSubscription(record({ status: "past_due", latestInvoiceStatus: "failed" }), now).premium).toBe(true);
    expect(
      entitlementFromSubscription(record({ status: "past_due", currentPeriodEnd: "2026-05-01T00:00:00.000Z" }), now).premium,
    ).toBe(false);
  });

  it("does not grant premium for incomplete or unpaid subscriptions", () => {
    expect(entitlementFromSubscription(record({ status: "incomplete" }), now).premium).toBe(false);
    expect(entitlementFromSubscription(record({ status: "unpaid" }), now).premium).toBe(false);
    expect(entitlementFromSubscription(null, now).premium).toBe(false);
  });
});
