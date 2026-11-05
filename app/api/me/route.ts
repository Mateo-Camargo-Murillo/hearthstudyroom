import { authMode, stripeConfigured } from "@/lib/env";
import { currentEntitlement, getViewer } from "@/lib/auth";
import { json } from "@/lib/http";

export async function GET() {
  const viewer = await getViewer();
  const entitlement = await currentEntitlement(viewer?.id ?? null);
  return json({
    authMode: authMode(),
    billingConfigured: stripeConfigured(),
    user: viewer,
    entitlement,
  });
}
