import { getViewer } from "@/lib/auth";
import { createCheckout } from "@/lib/billing";
import { publicOrigin, sameOrigin, stripeConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  const viewer = await getViewer();
  if (!viewer) return bad("unauthorized", "Create an account before subscribing.", 401);
  if (!viewer.emailVerified) {
    return bad("unverified", "Verify your email before starting a subscription.", 403);
  }
  if (!stripeConfigured()) {
    return bad(
      "unconfigured",
      "Stripe is not connected yet. Add the test secret key and the CAD price IDs, then try again. Premium stays locked until a verified subscription is stored.",
      503,
    );
  }
  const body = asRecord(await readJson(request));
  const interval = body?.interval === "year" ? "year" : body?.interval === "month" ? "month" : null;
  if (!interval) return bad("invalid", "Choose monthly or yearly.", 400);
  const result = await createCheckout(viewer, interval, publicOrigin(request));
  if ("error" in result) return bad("unconfigured", "Checkout could not be opened.", 503);
  return json({ url: result.url });
}
