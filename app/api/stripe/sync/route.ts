import { getViewer } from "@/lib/auth";
import { syncCustomerSubscriptions } from "@/lib/billing";
import { getSubscription } from "@/lib/data";
import { sameOrigin } from "@/lib/env";
import { entitlementFromSubscription } from "@/lib/entitlements";
import { bad, json } from "@/lib/http";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  const viewer = await getViewer();
  if (!viewer) return bad("unauthorized", "Sign in to refresh billing.", 401);
  await syncCustomerSubscriptions(viewer.id);
  const entitlement = entitlementFromSubscription(await getSubscription(viewer.id));
  return json({ entitlement });
}
