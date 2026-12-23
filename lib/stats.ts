import type { Goals, StudySession, Task } from "@/lib/types";

export type DayPoint = { date: string; minutes: number };

export type StudyStats = {
  totalMinutes: number;
  completedSessions: number;
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  currentStreak: number;
  longestStreak: number;
  averageFocusMinutes: number;
  completedTasks: number;
  weekDays: DayPoint[];
  heatmap: DayPoint[];
  dailyGoalMinutes: number | null;
  weeklyGoalMinutes: number | null;
  dailyProgress: number;
  weeklyProgress: number;
};

export function localDateKey(instant: string | number | Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function addDays(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekdayIndex(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function isValidTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function mondayOf(dateKey: string) {
  const day = weekdayIndex(dateKey);
  const delta = day === 0 ? 6 : day - 1;
  return addDays(dateKey, -delta);
}

export function computeStats(input: {
  sessions: StudySession[];
  tasks: Task[];
  goals: Goals;
  now?: Date;
  timeZone: string;
  includeAdvanced: boolean;
}): StudyStats {
  const now = input.now ?? new Date();
  const today = localDateKey(now, input.timeZone);
  const weekStart = mondayOf(today);
  const monthStart = `${today.slice(0, 8)}01`;
  const byDay = new Map<string, number>();

  let totalSeconds = 0;
  let completedSessions = 0;
  let focusSeconds = 0;
  for (const session of input.sessions) {
    if (session.phase !== "focus") continue;
    totalSeconds += session.elapsedSeconds;
    if (session.completed) {
      completedSessions += 1;
      focusSeconds += session.elapsedSeconds;
    }
    const key = localDateKey(session.endedAt, input.timeZone);
    byDay.set(key, (byDay.get(key) ?? 0) + session.elapsedSeconds / 60);
  }

  const minutesOn = (predicate: (date: string) => boolean) => {
    let sum = 0;
    for (const [date, minutes] of byDay) {
      if (predicate(date)) sum += minutes;
    }
    return Math.round(sum);
  };

  const studiedDays = [...byDay.keys()].filter((date) => (byDay.get(date) ?? 0) > 0).sort();
  const streaks = streakLengths(studiedDays, today);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    return { date, minutes: Math.round(byDay.get(date) ?? 0) };
  });
  const heatmap = input.includeAdvanced
    ? Array.from({ length: 119 }, (_, index) => {
        const date = addDays(today, index - 118);
        return { date, minutes: Math.round(byDay.get(date) ?? 0) };
      })
    : [];

  const todayMinutes = Math.round(byDay.get(today) ?? 0);
  const weekMinutes = minutesOn((date) => date >= weekStart && date <= today);
  const dailyGoal = input.includeAdvanced ? input.goals.dailyMinutes : null;
  const weeklyGoal = input.includeAdvanced ? input.goals.weeklyMinutes : null;

  return {
    totalMinutes: Math.round(totalSeconds / 60),
    completedSessions,
    todayMinutes,
    weekMinutes,
    monthMinutes: input.includeAdvanced ? minutesOn((date) => date >= monthStart && date <= today) : 0,
    currentStreak: streaks.current,
    longestStreak: input.includeAdvanced ? streaks.longest : 0,
    averageFocusMinutes:
      input.includeAdvanced && completedSessions > 0 ? Math.round(focusSeconds / 60 / completedSessions) : 0,
    completedTasks: input.tasks.filter((task) => task.completed).length,
    weekDays,
    heatmap,
    dailyGoalMinutes: dailyGoal,
    weeklyGoalMinutes: weeklyGoal,
    dailyProgress: dailyGoal ? Math.min(1, todayMinutes / dailyGoal) : 0,
    weeklyProgress: weeklyGoal ? Math.min(1, weekMinutes / weeklyGoal) : 0,
  };
}

function streakLengths(days: string[], today: string) {
  if (days.length === 0) return { current: 0, longest: 0 };
  let longest = 1;
  let run = 1;
  for (let index = 1; index < days.length; index += 1) {
    if (days[index] === addDays(days[index - 1], 1)) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 1;
    }
  }
  const last = days[days.length - 1];
  if (last !== today && last !== addDays(today, -1)) return { current: 0, longest };
  let current = 1;
  for (let index = days.length - 1; index > 0; index -= 1) {
    if (days[index] === addDays(days[index - 1], 1)) current += 1;
    else break;
  }
  return { current, longest };
}
