import { computeStats, localDateKey, mondayOf, type DayPoint } from "@/lib/stats";
import type { Goals, StudySession, Task } from "@/lib/types";

export type SharePeriod = "today" | "week" | "month" | "all";
export type ShareFormat = "story" | "square";

export type ShareCardModel = {
  period: SharePeriod;
  periodLabel: string;
  minutes: number;
  completedSessions: number;
  currentStreak: number;
  longestStreak: number;
  averageFocusMinutes: number;
  completedTasks: number;
  activity: DayPoint[];
  activityLabel: string;
  phrase: string;
  siteUrl: string;
  displayName: string | null;
  format: ShareFormat;
};

const PERIOD_LABEL: Record<SharePeriod, string> = {
  today: "Today",
  week: "This Week",
  month: "This Month",
  all: "All Time",
};

const PHRASES = [
  "Quiet hours add up.",
  "One more page, one more breath.",
  "The lamp is still on for you.",
  "Small sits. Steady flame.",
  "You kept the chair warm.",
  "Focus, then rest. Repeat.",
] as const;

export function periodLabel(period: SharePeriod) {
  return PERIOD_LABEL[period];
}

export function shareSiteUrl() {
  if (typeof window !== "undefined" && window.location?.origin) {
    try {
      const host = window.location.hostname;
      if (host && host !== "localhost" && host !== "127.0.0.1") return window.location.origin.replace(/\/$/, "");
    } catch {
      /* fall through */
    }
  }
  return "https://hearthstudyroom.com";
}

export function pickPhrase(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PHRASES[hash % PHRASES.length];
}

export function formatShareMinutes(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

/**
 * Build share-card numbers from the same sessions the dashboard uses.
 * Always uses full history so free users can share month / averages without
 * changing what the My Progress page itself displays.
 */
export function buildShareCardModel(input: {
  sessions: StudySession[];
  tasks: Task[];
  goals: Goals;
  timeZone: string;
  period: SharePeriod;
  format: ShareFormat;
  showName: boolean;
  displayName: string | null;
  now?: Date;
}): ShareCardModel {
  const now = input.now ?? new Date();
  const full = computeStats({
    sessions: input.sessions,
    tasks: input.tasks,
    goals: input.goals,
    timeZone: input.timeZone,
    includeAdvanced: true,
    now,
  });
  const today = localDateKey(now, input.timeZone);
  const weekStart = mondayOf(today);
  const monthStart = `${today.slice(0, 8)}01`;

  const inPeriod = (endedAt: string) => {
    const key = localDateKey(endedAt, input.timeZone);
    if (input.period === "today") return key === today;
    if (input.period === "week") return key >= weekStart && key <= today;
    if (input.period === "month") return key >= monthStart && key <= today;
    return true;
  };

  let minutes = 0;
  let completedSessions = 0;
  for (const session of input.sessions) {
    if (session.phase !== "focus" || !inPeriod(session.endedAt)) continue;
    minutes += session.elapsedSeconds / 60;
    if (session.completed) completedSessions += 1;
  }
  minutes = Math.round(minutes);

  let activity: DayPoint[];
  let activityLabel: string;
  if (input.period === "today") {
    activity = [{ date: today, minutes: full.todayMinutes }];
    activityLabel = "Today";
  } else if (input.period === "month") {
    activity = full.heatmap.slice(-28);
    activityLabel = "Last 28 days";
  } else if (input.period === "all") {
    activity = full.heatmap.length > 0 ? full.heatmap.slice(-56) : full.weekDays;
    activityLabel = full.heatmap.length > 0 ? "Recent weeks" : "This week";
  } else {
    activity = full.weekDays;
    activityLabel = "This week";
  }

  const name = input.showName ? (input.displayName?.trim() || null) : null;
  return {
    period: input.period,
    periodLabel: PERIOD_LABEL[input.period],
    minutes,
    completedSessions,
    currentStreak: full.currentStreak,
    longestStreak: full.longestStreak,
    averageFocusMinutes: full.averageFocusMinutes,
    completedTasks: full.completedTasks,
    activity,
    activityLabel,
    phrase: pickPhrase(`${input.period}:${minutes}:${completedSessions}:${today}`),
    siteUrl: shareSiteUrl(),
    displayName: name,
    format: input.format,
  };
}

export type { DayPoint };
