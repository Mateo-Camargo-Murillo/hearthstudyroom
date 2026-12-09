import { currentEntitlement } from "@/lib/auth";
import { getPreferences, savePreferences } from "@/lib/data";
import { sanitizePreferences } from "@/lib/preferences";
import { bad, guard, json, readJson } from "@/lib/http";

export async function GET(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const stored = await getPreferences(guarded.viewer.id);
  const entitlement = await currentEntitlement(guarded.viewer.id);
  const { preferences } = sanitizePreferences(stored, entitlement.premium);
  return json({ preferences, entitlement });
}

export async function PUT(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const entitlement = await currentEntitlement(guarded.viewer.id);
  const { preferences, rejectedPremium } = sanitizePreferences(await readJson(request), entitlement.premium);
  if (rejectedPremium) {
    return bad("premium_required", "That setting is part of Premium. The free room keeps the classic timer and three sound beds.", 403);
  }
  const saved = await savePreferences(guarded.viewer.id, preferences);
  return json({ preferences: saved });
}
