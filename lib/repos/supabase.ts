import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { supabaseAdminConfigured } from "@/lib/env";
import { mapGoals, mapPreferences, mapSession, mapSubscription, mapTask } from "@/lib/repos/map";
import { randomId } from "@/lib/tokens";
import type { Goals, Preferences, StudySession, SubscriptionRecord, Task } from "@/lib/types";

function fail(error: { message: string } | null, label: string) {
  if (error) throw new Error(`${label}: ${error.message}`);
}

async function userDb() {
  return createSupabaseServer();
}

function adminDb() {
  if (!supabaseAdminConfigured()) throw new Error("supabase_admin_unconfigured");
  return createSupabaseAdmin();
}

export async function updateDisplayName(userId: string, displayName: string) {
  const db = await userDb();
  const { error } = await db.from("profiles").update({ display_name: displayName, updated_at: new Date().toISOString() }).eq("id", userId);
  fail(error, "profile");
}

export async function getPreferences(userId: string) {
  const db = await userDb();
  const { data, error } = await db.from("preferences").select("*").eq("user_id", userId).maybeSingle();
  fail(error, "preferences");
  return mapPreferences((data ?? undefined) as Record<string, unknown> | undefined);
}

export async function savePreferences(userId: string, preferences: Preferences) {
  const db = await userDb();
  const { error } = await db.from("preferences").upsert({
    user_id: userId,
    theme: preferences.theme,
    last_room: preferences.lastRoom,
    timer_auto_switch: preferences.timerAutoSwitch,
    notifications_enabled: preferences.notificationsEnabled,
    sound_volumes: preferences.soundVolumes,
    active_sounds: preferences.activeSounds,
    timer_presets: preferences.timerPresets,
    long_break_interval: preferences.longBreakInterval,
    custom_focus_minutes: preferences.customFocusMinutes,
    custom_short_break_minutes: preferences.customShortBreakMinutes,
    custom_long_break_minutes: preferences.customLongBreakMinutes,
    routine: preferences.routine,
    favourite_rooms: preferences.favouriteRooms,
    master_volume: preferences.masterVolume,
    updated_at: new Date().toISOString(),
  });
  fail(error, "preferences");
  return getPreferences(userId);
}

export async function listTasks(userId: string) {
  const db = await userDb();
  const { data, error } = await db.from("tasks").select("*").eq("user_id", userId).order("position", { ascending: true });
  fail(error, "tasks");
  return (data ?? []).map((row) => mapTask(row as Record<string, unknown>));
}

export async function countTasks(userId: string) {
  const db = await userDb();
  const { count, error } = await db.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", userId);
  fail(error, "tasks");
  return count ?? 0;
}

export async function createTask(userId: string, input: { title: string; priority: Task["priority"]; dueOn: string | null; listName: string | null }) {
  const db = await userDb();
  const existing = await listTasks(userId);
  const position = existing.reduce((max, task) => Math.max(max, task.position), 0) + 1;
  const id = randomId();
  const { error } = await db.from("tasks").insert({
    id,
    user_id: userId,
    title: input.title,
    priority: input.priority,
    due_on: input.dueOn,
    list_name: input.listName,
    position,
  });
  fail(error, "tasks");
  const { data, error: readError } = await db.from("tasks").select("*").eq("id", id).maybeSingle();
  fail(readError, "tasks");
  return mapTask(data as Record<string, unknown>);
}

export async function updateTask(userId: string, taskId: string, patch: Partial<Pick<Task, "title" | "completed" | "priority" | "dueOn" | "listName">>) {
  const db = await userDb();
  const { data: existing, error: readError } = await db.from("tasks").select("*").eq("id", taskId).eq("user_id", userId).maybeSingle();
  fail(readError, "tasks");
  if (!existing) return null;
  const current = mapTask(existing as Record<string, unknown>);
  const completed = patch.completed ?? current.completed;
  const { error } = await db.from("tasks").update({
    title: patch.title ?? current.title,
    completed,
    completed_at: completed ? current.completedAt ?? new Date().toISOString() : null,
    priority: patch.priority === undefined ? current.priority : patch.priority,
    due_on: patch.dueOn === undefined ? current.dueOn : patch.dueOn,
    list_name: patch.listName === undefined ? current.listName : patch.listName,
  }).eq("id", taskId).eq("user_id", userId);
  fail(error, "tasks");
  const { data } = await db.from("tasks").select("*").eq("id", taskId).maybeSingle();
  return data ? mapTask(data as Record<string, unknown>) : null;
}

export async function deleteTask(userId: string, taskId: string) {
  const db = await userDb();
  const { data, error } = await db.from("tasks").delete().eq("id", taskId).eq("user_id", userId).select("id");
  fail(error, "tasks");
  return (data ?? []).length > 0;
}

export async function addSession(userId: string, session: Omit<StudySession, "id"> & { id?: string }) {
  const db = await userDb();
  const id = session.id ?? randomId();
  const { error } = await db.from("study_sessions").upsert({
    id,
    user_id: userId,
    room_id: session.roomId,
    phase: session.phase,
    planned_seconds: session.plannedSeconds,
    elapsed_seconds: session.elapsedSeconds,
    started_at: session.startedAt,
    ended_at: session.endedAt,
    completed: session.completed,
  }, { onConflict: "id", ignoreDuplicates: true });
  fail(error, "sessions");
  return id;
}

export async function listSessions(userId: string, sinceIso: string) {
  const db = await userDb();
  const { data, error } = await db.from("study_sessions").select("*").eq("user_id", userId).gte("ended_at", sinceIso).order("ended_at", { ascending: true });
  fail(error, "sessions");
  return (data ?? []).map((row) => mapSession(row as Record<string, unknown>));
}

export async function countSessionsSince(userId: string, sinceIso: string) {
  const db = await userDb();
  const { count, error } = await db.from("study_sessions").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("started_at", sinceIso);
  fail(error, "sessions");
  return count ?? 0;
}

export async function getGoals(userId: string) {
  const db = await userDb();
  const { data, error } = await db.from("study_goals").select("*").eq("user_id", userId).maybeSingle();
  fail(error, "goals");
  return mapGoals((data ?? undefined) as Record<string, unknown> | undefined);
}

export async function saveGoals(userId: string, goals: Goals) {
  const db = await userDb();
  const { error } = await db.from("study_goals").upsert({
    user_id: userId,
    daily_minutes: goals.dailyMinutes,
    weekly_minutes: goals.weeklyMinutes,
    updated_at: new Date().toISOString(),
  });
  fail(error, "goals");
  return getGoals(userId);
}

export async function getStripeCustomer(userId: string) {
  const db = await userDb();
  const { data, error } = await db.from("stripe_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  fail(error, "billing");
  return data?.stripe_customer_id ?? null;
}

export async function findUserIdByCustomer(customerId: string) {
  const db = adminDb();
  const { data, error } = await db.from("stripe_customers").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  fail(error, "billing");
  return data?.user_id ?? null;
}

export async function saveStripeCustomer(userId: string, customerId: string) {
  const db = adminDb();
  const { error } = await db.from("stripe_customers").upsert({ user_id: userId, stripe_customer_id: customerId });
  fail(error, "billing");
}

export async function getSubscription(userId: string) {
  const db = await userDb();
  const { data, error } = await db.from("subscriptions").select("*").eq("user_id", userId).maybeSingle();
  fail(error, "billing");
  return mapSubscription((data ?? undefined) as Record<string, unknown> | undefined);
}

export async function saveSubscription(userId: string, record: SubscriptionRecord) {
  const db = adminDb();
  const existing = await db.from("subscriptions").select("latest_invoice_status").eq("user_id", userId).maybeSingle();
  const { error } = await db.from("subscriptions").upsert({
    user_id: userId,
    stripe_subscription_id: record.stripeSubscriptionId,
    stripe_price_id: record.stripePriceId,
    status: record.status,
    current_period_end: record.currentPeriodEnd,
    cancel_at_period_end: record.cancelAtPeriodEnd,
    plan_interval: record.planInterval,
    latest_invoice_status: record.latestInvoiceStatus ?? existing.data?.latest_invoice_status ?? null,
    updated_at: new Date().toISOString(),
  });
  fail(error, "billing");
}

export async function setInvoiceStatusBySubscription(stripeSubscriptionId: string, status: string) {
  const db = adminDb();
  const { error } = await db.from("subscriptions").update({
    latest_invoice_status: status,
    updated_at: new Date().toISOString(),
  }).eq("stripe_subscription_id", stripeSubscriptionId);
  fail(error, "billing");
}

export async function getNotebook(userId: string) {
  const db = await userDb();
  const { data, error } = await db.from("notebooks").select("data").eq("user_id", userId).maybeSingle();
  fail(error, "notebook");
  return data?.data ?? null;
}

export async function saveNotebookRecord(userId: string, payload: unknown) {
  const db = await userDb();
  const { error } = await db.from("notebooks").upsert({
    user_id: userId,
    data: payload,
    updated_at: new Date().toISOString(),
  });
  fail(error, "notebook");
}

/** First-time copy of browser notes. Uses the secret key so a free account can keep pages it already wrote. */
export async function importNotebookRecord(userId: string, payload: unknown) {
  const db = adminDb();
  const { error } = await db.from("notebooks").upsert({
    user_id: userId,
    data: payload,
    updated_at: new Date().toISOString(),
  });
  fail(error, "notebook");
}

export async function stripeEventProcessed(id: string) {
  const db = adminDb();
  const { data, error } = await db.from("stripe_events").select("id, status").eq("id", id).maybeSingle();
  fail(error, "billing");
  return data?.status === "processed";
}

export async function markStripeEventProcessed(id: string, type: string) {
  const db = adminDb();
  const { error } = await db.from("stripe_events").upsert({
    id,
    type,
    status: "processed",
    processed_at: new Date().toISOString(),
  });
  fail(error, "billing");
}

export async function claimStripeEvent(id: string, type: string) {
  return !(await stripeEventProcessed(id)) && Boolean(type);
}

export async function releaseStripeEvent(id: string) {
  const db = adminDb();
  const { error } = await db.from("stripe_events").delete().eq("id", id).neq("status", "processed");
  fail(error, "billing");
}

export async function insertContact(input: { name: string; email: string; message: string }) {
  const db = adminDb();
  const { error } = await db.from("contact_messages").insert({ id: randomId(), ...input });
  fail(error, "contact");
}
