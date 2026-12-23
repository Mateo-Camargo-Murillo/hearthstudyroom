import { authMode, productionStoreReady, stripeConfigured } from "@/lib/env";
import { currentEntitlement, getViewer } from "@/lib/auth";
import { json } from "@/lib/http";
import { DEFAULT_ENTITLEMENT } from "@/lib/types";

export async function GET() {
  if (!productionStoreReady()) {
    return json({
      authMode: authMode(),
      billingConfigured: stripeConfigured(),
      user: null,
      entitlement: { ...DEFAULT_ENTITLEMENT },
    });
  }
  const viewer = await getViewer();
  const entitlement = await currentEntitlement(viewer?.id ?? null);
  return json({
    authMode: authMode(),
    billingConfigured: stripeConfigured(),
    user: viewer,
    entitlement,
  });
}
