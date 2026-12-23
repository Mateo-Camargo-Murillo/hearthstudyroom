import { currentEntitlement } from "@/lib/auth";
import { addSession, countSessionsSince, listSessions, listTasks } from "@/lib/data";
import { getRoom, isFreeRoom } from "@/lib/rooms";
import { asRecord, bad, guard, json, readJson } from "@/lib/http";
import type { Phase } from "@/lib/types";

/** History for Share Progress (and similar). Does not change how the dashboard tallies. */
export async function GET(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 400).toISOString();
  const [sessions, tasks] = await Promise.all([
    listSessions(guarded.viewer.id, since),
    listTasks(guarded.viewer.id),
  ]);
  return json({ sessions, tasks });
}

export async function POST(request: Request) {
  const guarded = await guard(request);
  if ("error" in guarded && guarded.error) return guarded.error;
  const body = asRecord(await readJson(request));
  if (!body) return bad("invalid", "The session could not be read.", 400);
  const phase: Phase = body.phase === "short_break" || body.phase === "long_break" ? body.phase : "focus";
  const entitlement = await currentEntitlement(guarded.viewer.id);
  const requested = typeof body.roomId === "string" && getRoom(body.roomId) ? getRoom(body.roomId)!.id : "rainy-bedroom";
  const roomId = entitlement.premium || isFreeRoom(requested) ? requested : "rainy-bedroom";
  const plannedSeconds = numberIn(body.plannedSeconds, 1, 180 * 60);
  const elapsedSeconds = numberIn(body.elapsedSeconds, 0, 8 * 60 * 60);
  const startedAt = dateIso(body.startedAt);
  const endedAt = dateIso(body.endedAt);
  if (plannedSeconds == null || elapsedSeconds == null || !startedAt || !endedAt) {
    return bad("invalid", "That study session is missing a time.", 400);
  }
  if (elapsedSeconds > plannedSeconds + 5) return bad("invalid", "The recorded time is longer than the session.", 400);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  if ((await countSessionsSince(guarded.viewer.id, since)) >= 200) {
    return bad("limit", "Too many sessions were saved today.", 400);
  }
  const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : undefined;
  const savedId = await addSession(guarded.viewer.id, {
    id,
    roomId,
    phase,
    plannedSeconds,
    elapsedSeconds,
    startedAt,
    endedAt,
    completed: body.completed === true,
  });
  return json({ id: savedId }, 201);
}

function numberIn(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

function dateIso(value: unknown) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (Math.abs(date.getTime() - Date.now()) > 1000 * 60 * 60 * 24 * 14) return null;
  return date.toISOString();
}
