import { afterAll, describe, expect, it } from "vitest";
import { sql } from "@/lib/db";
import { entitlementFromSubscription } from "@/lib/entitlements";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  createLocalUser,
  findUserByEmail,
  getPreferences,
  savePreferences,
  saveSubscription,
  getSubscription,
  getNotebook,
  saveNotebookRecord,
  stripeEventProcessed,
  markStripeEventProcessed,
} from "@/lib/repos/sql";
import { sanitizePreferences } from "@/lib/preferences";

describe("database entitlement trigger", () => {
  const email = `reader-${Date.now()}@example.com`;
  let userId = "";

  afterAll(async () => {
    if (userId) await sql(`delete from users where id = $1`, [userId]);
  });

  it("stores a hashed password and strips premium fields until a subscription is active", async () => {
    const passwordHash = await hashPassword("correct horse battery");
    userId = await createLocalUser({ email, passwordHash, displayName: "Reader" });
    const user = await findUserByEmail(email);
    expect(user?.id).toBe(userId);
    expect(await verifyPassword("correct horse battery", user!.password_hash)).toBe(true);
    expect(await verifyPassword("nope", user!.password_hash)).toBe(false);

    const requested = sanitizePreferences({ lastRoom: "ocean-view", customFocusMinutes: 40, favouriteRooms: ["ocean-view"] }, true);
    await savePreferences(userId, requested.preferences);
    const stored = await getPreferences(userId);
    expect(stored.lastRoom).toBe("rainy-bedroom");
    expect(stored.customFocusMinutes).toBeNull();
    expect(stored.favouriteRooms).toEqual([]);

    await saveSubscription(userId, {
      stripeSubscriptionId: "sub_test",
      stripePriceId: "price_test",
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 86_400_000).toISOString(),
      cancelAtPeriodEnd: true,
      planInterval: "year",
      latestInvoiceStatus: "paid",
    });
    expect(entitlementFromSubscription(await getSubscription(userId)).premium).toBe(true);
    await savePreferences(userId, requested.preferences);
    const unlocked = await getPreferences(userId);
    expect(unlocked.lastRoom).toBe("ocean-view");
    expect(unlocked.customFocusMinutes).toBe(40);

    await saveNotebookRecord(userId, { subjects: [{ id: "s1", name: "History" }], notes: [], plan: "", blocks: [], reflections: [] });
    expect(await getNotebook(userId)).toMatchObject({ subjects: [{ name: "History" }] });

    expect(await stripeEventProcessed("evt_test")).toBe(false);
    await markStripeEventProcessed("evt_test", "invoice.paid");
    expect(await stripeEventProcessed("evt_test")).toBe(true);
  });
});
