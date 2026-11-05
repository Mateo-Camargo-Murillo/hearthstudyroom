import { currentEntitlement } from "@/lib/auth";
import { getGoals, saveGoals } from "@/lib/data";
import { asRecord, bad, guard, json, readJson } from "@/lib/http";

export async function GET(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const entitlement = await currentEntitlement(guarded.viewer.id);
  const goals = await getGoals(guarded.viewer.id);
  return json({ goals: entitlement.premium ? goals : { dailyMinutes: null, weeklyMinutes: null }, premium: entitlement.premium });
}

export async function PUT(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const entitlement = await currentEntitlement(guarded.viewer.id);
  if (!entitlement.premium) {
    return bad("premium_required", "Personal study goals are part of Premium.", 403);
  }
  const body = asRecord(await readJson(request));
  const daily = minutes(body?.dailyMinutes);
  const weekly = minutes(body?.weeklyMinutes);
  if (daily === undefined || weekly === undefined) return bad("invalid", "Goals are in minutes, up to a full day or a full week.", 400);
  const goals = await saveGoals(guarded.viewer.id, { dailyMinutes: daily, weeklyMinutes: weekly });
  return json({ goals });
}

function minutes(value: unknown) {
  if (value == null || value === "") return null;
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  if (rounded < 15 || rounded > 7 * 24 * 60) return undefined;
  return rounded;
}
