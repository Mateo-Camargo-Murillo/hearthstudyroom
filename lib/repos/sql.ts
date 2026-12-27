import { sql } from "@/lib/db";
import { mapGoals, mapPreferences, mapSession, mapSubscription, mapTask } from "@/lib/repos/map";
import { randomId } from "@/lib/tokens";
import type { Goals, Phase, Preferences, StudySession, SubscriptionRecord, Task } from "@/lib/types";

function json(value: unknown) {
  return JSON.stringify(value ?? null);
}

export async function createLocalUser(input: { email: string; passwordHash: string; displayName: string }) {
  const id = randomId();
  await sql(
    `with new_user as (
       insert into users (id, email, password_hash) values ($1, $2, $3) returning id
     ), profile as (
       insert into profiles (id, display_name) select id, $4 from new_user returning id
     ), preference as (
       insert into preferences (user_id) select id from new_user returning user_id
     )
     insert into study_goals (user_id) select id from new_user`,
    [id, input.email, input.passwordHash, input.displayName],
  );
  return id;
}

export async function findUserByEmail(email: string) {
  const rows = await sql<{ id: string; email: string; password_hash: string; email_verified_at: string | null; display_name: string | null }>(
    `select users.id, users.email, users.password_hash, users.email_verified_at, profiles.display_name
     from users left join profiles on profiles.id = users.id
     where users.email = $1`,
    [email],
  );
  return rows[0] ?? null;
}

export async function findUserById(id: string) {
  const rows = await sql<{ id: string; email: string; email_verified_at: string | null; display_name: string | null }>(
    `select users.id, users.email, users.email_verified_at, profiles.display_name
     from users left join profiles on profiles.id = users.id
     where users.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function markEmailVerified(userId: string) {
  await sql(`update users set email_verified_at = now(), updated_at = now() where id = $1`, [userId]);
}

export async function updatePasswordHash(userId: string, passwordHash: string) {
  await sql(`update users set password_hash = $2, updated_at = now() where id = $1`, [userId, passwordHash]);
}

export async function updateDisplayName(userId: string, displayName: string) {
  await sql(`update profiles set display_name = $2, updated_at = now() where id = $1`, [userId, displayName]);
}

export async function deleteLocalUser(userId: string) {
  await sql(`delete from users where id = $1`, [userId]);
}

export async function createSession(userId: string, tokenHash: string, expiresAt: Date) {
  const id = randomId();
  await sql(`insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, $4)`, [
    id,
    userId,
    tokenHash,
    expiresAt.toISOString(),
  ]);
  return id;
}

export async function findSessionUser(tokenHash: string) {
  const rows = await sql<{ id: string; email: string; email_verified_at: string | null; display_name: string | null }>(
    `select users.id, users.email, users.email_verified_at, profiles.display_name
     from sessions
     join users on users.id = sessions.user_id
     left join profiles on profiles.id = users.id
     where sessions.token_hash = $1 and sessions.expires_at > now() and users.email_verified_at is not null`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function deleteSession(tokenHash: string) {
  await sql(`delete from sessions where token_hash = $1`, [tokenHash]);
}

export async function saveEmailToken(userId: string, purpose: "verify" | "reset", tokenHash: string, expiresAt: Date) {
  await sql(`delete from email_tokens where user_id = $1 and purpose = $2`, [userId, purpose]);
  await sql(`insert into email_tokens (id, user_id, purpose, token_hash, expires_at) values ($1, $2, $3, $4, $5)`, [
    randomId(),
    userId,
    purpose,
    tokenHash,
    expiresAt.toISOString(),
  ]);
}

export async function consumeEmailToken(userId: string, purpose: "verify" | "reset", tokenHash: string) {
  const rows = await sql<{ id: string }>(
    `delete from email_tokens
     where user_id = $1 and purpose = $2 and token_hash = $3 and expires_at > now()
     returning id`,
    [userId, purpose, tokenHash],
  );
  return rows.length > 0;
}

export async function getPreferences(userId: string) {
  const rows = await sql<Record<string, unknown>>(`select * from preferences where user_id = $1`, [userId]);
  return mapPreferences(rows[0]);
}

export async function savePreferences(userId: string, preferences: Preferences) {
  await sql(
    `insert into preferences (
       user_id, theme, last_room, timer_auto_switch, notifications_enabled, sound_volumes, active_sounds,
       timer_presets, long_break_interval, custom_focus_minutes, custom_short_break_minutes, custom_long_break_minutes,
       routine, favourite_rooms, master_volume, updated_at
     ) values (
       $1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13::jsonb, $14::jsonb, $15, now()
     )
     on conflict (user_id) do update set
       theme = excluded.theme,
       last_room = excluded.last_room,
       timer_auto_switch = excluded.timer_auto_switch,
       notifications_enabled = excluded.notifications_enabled,
       sound_volumes = excluded.sound_volumes,
       active_sounds = excluded.active_sounds,
       timer_presets = excluded.timer_presets,
       long_break_interval = excluded.long_break_interval,
       custom_focus_minutes = excluded.custom_focus_minutes,
       custom_short_break_minutes = excluded.custom_short_break_minutes,
       custom_long_break_minutes = excluded.custom_long_break_minutes,
       routine = excluded.routine,
       favourite_rooms = excluded.favourite_rooms,
       master_volume = excluded.master_volume,
       updated_at = now()`,
    [
      userId,
      preferences.theme,
      preferences.lastRoom,
      preferences.timerAutoSwitch,
      preferences.notificationsEnabled,
      json(preferences.soundVolumes),
      json(preferences.activeSounds),
      json(preferences.timerPresets),
      preferences.longBreakInterval,
      preferences.customFocusMinutes,
      preferences.customShortBreakMinutes,
      preferences.customLongBreakMinutes,
      json(preferences.routine),
      json(preferences.favouriteRooms),
      preferences.masterVolume,
    ],
  );
  return getPreferences(userId);
}

export async function listTasks(userId: string) {
  const rows = await sql<Record<string, unknown>>(
    `select * from tasks where user_id = $1 order by position asc, created_at asc`,
    [userId],
  );
  return rows.map(mapTask);
}

export async function countTasks(userId: string) {
  const rows = await sql<{ count: string }>(`select count(*)::text as count from tasks where user_id = $1`, [userId]);
  return Number(rows[0]?.count ?? 0);
}

export async function createTask(userId: string, input: { title: string; priority: Task["priority"]; dueOn: string | null; listName: string | null }) {
  const id = randomId();
  const positionRows = await sql<{ next: number }>(`select coalesce(max(position), 0) + 1 as next from tasks where user_id = $1`, [userId]);
  await sql(
    `insert into tasks (id, user_id, title, priority, due_on, list_name, position) values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, userId, input.title, input.priority, input.dueOn, input.listName, positionRows[0]?.next ?? 1],
  );
  const rows = await sql<Record<string, unknown>>(`select * from tasks where id = $1 and user_id = $2`, [id, userId]);
  return mapTask(rows[0]);
}

export async function updateTask(userId: string, taskId: string, patch: Partial<Pick<Task, "title" | "completed" | "priority" | "dueOn" | "listName">>) {
  const existing = await sql<Record<string, unknown>>(`select * from tasks where id = $1 and user_id = $2`, [taskId, userId]);
  if (!existing[0]) return null;
  const current = mapTask(existing[0]);
  const completed = patch.completed ?? current.completed;
  const completedAt = completed ? current.completedAt ?? new Date().toISOString() : null;
  await sql(
    `update tasks set title = $3, completed = $4, completed_at = $5, priority = $6, due_on = $7, list_name = $8 where id = $1 and user_id = $2`,
    [
      taskId,
      userId,
      patch.title ?? current.title,
      completed,
      completedAt,
      patch.priority === undefined ? current.priority : patch.priority,
      patch.dueOn === undefined ? current.dueOn : patch.dueOn,
      patch.listName === undefined ? current.listName : patch.listName,
    ],
  );
  const rows = await sql<Record<string, unknown>>(`select * from tasks where id = $1 and user_id = $2`, [taskId, userId]);
  return rows[0] ? mapTask(rows[0]) : null;
}

export async function deleteTask(userId: string, taskId: string) {
  const rows = await sql<{ id: string }>(`delete from tasks where id = $1 and user_id = $2 returning id`, [taskId, userId]);
  return rows.length > 0;
}

export async function addSession(userId: string, session: Omit<StudySession, "id"> & { id?: string }) {
  const id = session.id ?? randomId();
  await sql(
    `insert into study_sessions (id, user_id, room_id, phase, planned_seconds, elapsed_seconds, started_at, ended_at, completed)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (id) do nothing`,
    [
      id,
      userId,
      session.roomId,
      session.phase,
      session.plannedSeconds,
      session.elapsedSeconds,
      session.startedAt,
      session.endedAt,
      session.completed,
    ],
  );
  return id;
}

export async function listSessions(userId: string, sinceIso: string) {
  const rows = await sql<Record<string, unknown>>(
    `select * from study_sessions where user_id = $1 and ended_at >= $2 order by ended_at asc`,
    [userId, sinceIso],
  );
  return rows.map(mapSession);
}

export async function countSessionsSince(userId: string, sinceIso: string) {
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count from study_sessions where user_id = $1 and started_at >= $2`,
    [userId, sinceIso],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function getGoals(userId: string) {
  const rows = await sql<Record<string, unknown>>(`select * from study_goals where user_id = $1`, [userId]);
  return mapGoals(rows[0]);
}

export async function saveGoals(userId: string, goals: Goals) {
  await sql(
    `insert into study_goals (user_id, daily_minutes, weekly_minutes, updated_at)
     values ($1, $2, $3, now())
     on conflict (user_id) do update set daily_minutes = excluded.daily_minutes, weekly_minutes = excluded.weekly_minutes, updated_at = now()`,
    [userId, goals.dailyMinutes, goals.weeklyMinutes],
  );
  return getGoals(userId);
}

export async function getStripeCustomer(userId: string) {
  const rows = await sql<{ stripe_customer_id: string }>(`select stripe_customer_id from stripe_customers where user_id = $1`, [userId]);
  return rows[0]?.stripe_customer_id ?? null;
}

export async function findUserIdByCustomer(customerId: string) {
  const rows = await sql<{ user_id: string }>(`select user_id from stripe_customers where stripe_customer_id = $1`, [customerId]);
  return rows[0]?.user_id ?? null;
}

export async function saveStripeCustomer(userId: string, customerId: string) {
  await sql(
    `insert into stripe_customers (user_id, stripe_customer_id) values ($1, $2)
     on conflict (user_id) do update set stripe_customer_id = excluded.stripe_customer_id`,
    [userId, customerId],
  );
}

export async function getSubscription(userId: string) {
  const rows = await sql<Record<string, unknown>>(`select * from subscriptions where user_id = $1`, [userId]);
  return mapSubscription(rows[0]);
}

export async function saveSubscription(userId: string, record: SubscriptionRecord) {
  const existing = await getSubscription(userId);
  await sql(
    `insert into subscriptions (
       user_id, stripe_subscription_id, stripe_price_id, status, current_period_end, cancel_at_period_end, plan_interval, latest_invoice_status, updated_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     on conflict (user_id) do update set
       stripe_subscription_id = excluded.stripe_subscription_id,
       stripe_price_id = excluded.stripe_price_id,
       status = excluded.status,
       current_period_end = excluded.current_period_end,
       cancel_at_period_end = excluded.cancel_at_period_end,
       plan_interval = excluded.plan_interval,
       latest_invoice_status = coalesce(excluded.latest_invoice_status, subscriptions.latest_invoice_status),
       updated_at = now()`,
    [
      userId,
      record.stripeSubscriptionId,
      record.stripePriceId,
      record.status,
      record.currentPeriodEnd,
      record.cancelAtPeriodEnd,
      record.planInterval,
      record.latestInvoiceStatus ?? existing?.latestInvoiceStatus ?? null,
    ],
  );
}

export async function setInvoiceStatusBySubscription(stripeSubscriptionId: string, status: string) {
  await sql(
    `update subscriptions set latest_invoice_status = $2, updated_at = now() where stripe_subscription_id = $1`,
    [stripeSubscriptionId, status],
  );
}

export async function getNotebook(userId: string) {
  const rows = await sql<{ data: unknown }>(`select data from notebooks where user_id = $1`, [userId]);
  return rows[0]?.data ?? null;
}

export async function saveNotebookRecord(userId: string, data: unknown) {
  await sql(
    `insert into notebooks (user_id, data, updated_at) values ($1, $2::jsonb, now())
     on conflict (user_id) do update set data = excluded.data, updated_at = now()`,
    [userId, JSON.stringify(data)],
  );
}

export async function importNotebookRecord(userId: string, data: unknown) {
  await saveNotebookRecord(userId, data);
}

export async function deleteSessionsForUser(userId: string) {
  await sql(`delete from sessions where user_id = $1`, [userId]);
}

export async function stripeEventProcessed(id: string) {
  const rows = await sql<{ id: string }>(
    `select id from stripe_events where id = $1 and status = 'processed'`,
    [id],
  );
  return rows.length > 0;
}

export async function markStripeEventProcessed(id: string, type: string) {
  await sql(
    `insert into stripe_events (id, type, status, processed_at) values ($1, $2, 'processed', now())
     on conflict (id) do update set status = 'processed', type = excluded.type, processed_at = now()`,
    [id, type],
  );
}

export async function claimStripeEvent(id: string, type: string) {
  return !(await stripeEventProcessed(id)) && Boolean(type);
}

export async function releaseStripeEvent(id: string) {
  await sql(`delete from stripe_events where id = $1 and status <> 'processed'`, [id]);
}

export async function insertContact(input: { name: string; email: string; message: string }) {
  await sql(`insert into contact_messages (id, name, email, message) values ($1, $2, $3, $4)`, [
    randomId(),
    input.name,
    input.email,
    input.message,
  ]);
}

export function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}

export type { Phase };
