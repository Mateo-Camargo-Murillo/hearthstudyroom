import { deleteCurrentUser, getViewer } from "@/lib/auth";
import { cancelStripeCustomer } from "@/lib/billing";
import { updateDisplayName } from "@/lib/data";
import { sameOrigin } from "@/lib/env";
import { asRecord, bad, guard, json, readJson } from "@/lib/http";
import { readDisplayName } from "@/lib/validators";

export async function PATCH(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const body = asRecord(await readJson(request));
  const displayName = readDisplayName(body?.displayName);
  if (!displayName) return bad("invalid", "Display names can be up to 40 characters.", 400);
  await updateDisplayName(guarded.viewer.id, displayName);
  return json({ ok: true, displayName });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  const viewer = await getViewer();
  if (!viewer) return bad("unauthorized", "Sign in to continue.", 401);
  const body = asRecord(await readJson(request));
  if (body?.confirm !== "delete") return bad("invalid", "Type delete to confirm account removal.", 400);
  try {
    await cancelStripeCustomer(viewer.id);
    await deleteCurrentUser(viewer);
  } catch {
    return bad("error", "The account could not be deleted. If a subscription is still open in Stripe, close it and try again.", 502);
  }
  return json({ ok: true });
}
