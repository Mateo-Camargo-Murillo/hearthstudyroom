import { DEFAULT_PREFERENCES, type Goals, type Preferences, type StudySession, type SubscriptionRecord, type Task } from "@/lib/types";

export function asObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

export function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

export function iso(value: unknown) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function mapPreferences(row: Record<string, unknown> | undefined): Preferences {
  if (!row) return { ...DEFAULT_PREFERENCES, soundVolumes: { ...DEFAULT_PREFERENCES.soundVolumes } };
  const volumes: Record<string, number> = {};
  for (const [key, value] of Object.entries(asObject(row.sound_volumes))) {
    if (typeof value === "number") volumes[key] = value;
  }
  return {
    theme: row.theme === "light" || row.theme === "dark" || row.theme === "system" ? row.theme : "system",
    lastRoom: typeof row.last_room === "string" ? row.last_room : DEFAULT_PREFERENCES.lastRoom,
    timerAutoSwitch: row.timer_auto_switch !== false,
    notificationsEnabled: row.notifications_enabled === true,
    soundVolumes: { ...DEFAULT_PREFERENCES.soundVolumes, ...volumes },
    activeSounds: asArray(row.active_sounds).filter((item): item is string => typeof item === "string"),
    timerPresets: asArray(row.timer_presets) as Preferences["timerPresets"],
    longBreakInterval: typeof row.long_break_interval === "number" ? row.long_break_interval : 4,
    customFocusMinutes: typeof row.custom_focus_minutes === "number" ? row.custom_focus_minutes : null,
    customShortBreakMinutes: typeof row.custom_short_break_minutes === "number" ? row.custom_short_break_minutes : null,
    customLongBreakMinutes: typeof row.custom_long_break_minutes === "number" ? row.custom_long_break_minutes : null,
    routine: (asObject(row.routine).name ? asObject(row.routine) : null) as Preferences["routine"],
    favouriteRooms: asArray(row.favourite_rooms).filter((item): item is string => typeof item === "string"),
    masterVolume: typeof row.master_volume === "number" ? row.master_volume : Number(row.master_volume ?? 0.7),
  };
}

export function mapTask(row: Record<string, unknown>): Task {
  const priority = row.priority;
  return {
    id: String(row.id),
    title: String(row.title),
    completed: row.completed === true,
    completedAt: iso(row.completed_at),
    priority: priority === "low" || priority === "normal" || priority === "high" ? priority : null,
    dueOn: typeof row.due_on === "string" ? row.due_on : null,
    listName: typeof row.list_name === "string" ? row.list_name : null,
    position: Number(row.position ?? 0),
    createdAt: iso(row.created_at) ?? new Date(0).toISOString(),
  };
}

export function mapSession(row: Record<string, unknown>): StudySession {
  const phase = row.phase === "short_break" || row.phase === "long_break" ? row.phase : "focus";
  return {
    id: String(row.id),
    roomId: String(row.room_id),
    phase,
    plannedSeconds: Number(row.planned_seconds),
    elapsedSeconds: Number(row.elapsed_seconds),
    startedAt: iso(row.started_at) ?? new Date(0).toISOString(),
    endedAt: iso(row.ended_at) ?? new Date(0).toISOString(),
    completed: row.completed === true,
  };
}

export function mapGoals(row: Record<string, unknown> | undefined): Goals {
  if (!row) return { dailyMinutes: null, weeklyMinutes: null };
  return {
    dailyMinutes: row.daily_minutes == null ? null : Number(row.daily_minutes),
    weeklyMinutes: row.weekly_minutes == null ? null : Number(row.weekly_minutes),
  };
}

export function mapSubscription(row: Record<string, unknown> | undefined): SubscriptionRecord | null {
  if (!row) return null;
  const interval = row.plan_interval;
  return {
    stripeSubscriptionId: row.stripe_subscription_id ? String(row.stripe_subscription_id) : null,
    stripePriceId: row.stripe_price_id ? String(row.stripe_price_id) : null,
    status: String(row.status),
    currentPeriodEnd: iso(row.current_period_end),
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
    planInterval: interval === "month" || interval === "year" ? interval : null,
    latestInvoiceStatus: row.latest_invoice_status ? String(row.latest_invoice_status) : null,
  };
}
