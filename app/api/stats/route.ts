import { currentEntitlement } from "@/lib/auth";
import { getGoals, listSessions, listTasks } from "@/lib/data";
import { guard, json } from "@/lib/http";
import { computeStats, isValidTimeZone } from "@/lib/stats";

export async function GET(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const url = new URL(request.url);
  const requested = url.searchParams.get("timeZone") || "UTC";
  const timeZone = isValidTimeZone(requested) ? requested : "UTC";
  const entitlement = await currentEntitlement(guarded.viewer.id);
  const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 400).toISOString();
  const [sessions, tasks, goals] = await Promise.all([
    listSessions(guarded.viewer.id, since),
    listTasks(guarded.viewer.id),
    getGoals(guarded.viewer.id),
  ]);
  const stats = computeStats({
    sessions,
    tasks,
    goals,
    timeZone,
    includeAdvanced: entitlement.premium,
  });
  return json({ stats, premium: entitlement.premium, timeZone });
}
