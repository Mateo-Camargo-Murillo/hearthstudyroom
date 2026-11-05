import { DEFAULT_ENTITLEMENT, type Entitlement, type SubscriptionRecord } from "@/lib/types";

export function entitlementFromSubscription(
  record: SubscriptionRecord | null,
  now = new Date(),
): Entitlement {
  if (!record) return { ...DEFAULT_ENTITLEMENT };
  const end = record.currentPeriodEnd ? new Date(record.currentPeriodEnd) : null;
  const inPeriod = end != null && !Number.isNaN(end.getTime()) && end.getTime() > now.getTime();
  const periodMissingOrOpen = end == null || Number.isNaN(end.getTime());
  let premium = false;
  if (record.status === "active" || record.status === "trialing") {
    premium = periodMissingOrOpen || inPeriod;
  } else if ((record.status === "past_due" || record.status === "canceled") && inPeriod) {
    premium = true;
  }
  return {
    premium,
    status: record.status,
    currentPeriodEnd: record.currentPeriodEnd,
    cancelAtPeriodEnd: record.cancelAtPeriodEnd,
    planInterval: record.planInterval,
    latestInvoiceStatus: record.latestInvoiceStatus,
  };
}
