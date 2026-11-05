import { describe, expect, it } from "vitest";
import { recordFromSubscription } from "@/lib/stripe/record";
import { entitlementFromSubscription } from "@/lib/entitlements";

describe("stripe subscription records", () => {
  const subscription = {
    id: "sub_123",
    status: "active",
    cancel_at_period_end: false,
    metadata: { userId: "user_1" },
    customer: "cus_123",
    items: {
      data: [
        {
          current_period_end: Math.floor(Date.parse("2026-07-01T00:00:00.000Z") / 1000),
          price: { id: "price_month", recurring: { interval: "month" } },
        },
      ],
    },
  };

  it("reads the period end from the subscription item", () => {
    const record = recordFromSubscription(subscription);
    expect(record.currentPeriodEnd).toBe("2026-07-01T00:00:00.000Z");
    expect(record.planInterval).toBe("month");
    expect(entitlementFromSubscription(record, new Date("2026-06-15T00:00:00.000Z")).premium).toBe(true);
  });

  it("ends access immediately when Stripe deletes the subscription", () => {
    const now = new Date("2026-06-20T00:00:00.000Z");
    const record = recordFromSubscription(subscription, { ended: true, now });
    expect(record.status).toBe("canceled");
    expect(entitlementFromSubscription(record, now).premium).toBe(false);
  });
});
