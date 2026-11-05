import { getViewer } from "@/lib/auth";
import { createPortal } from "@/lib/billing";
import { publicOrigin, sameOrigin } from "@/lib/env";
import { bad, json } from "@/lib/http";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  const viewer = await getViewer();
  if (!viewer) return bad("unauthorized", "Sign in to manage billing.", 401);
  const result = await createPortal(viewer, publicOrigin(request));
  if ("error" in result && result.error === "no_customer") {
    return bad("none", "There is no Stripe customer on this account yet.", 404);
  }
  if ("error" in result) {
    return bad("unconfigured", "The billing portal is not available until Stripe is connected.", 503);
  }
  return json({ url: result.url });
}
