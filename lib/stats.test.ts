import { describe, expect, it } from "vitest";
import { computeStats } from "@/lib/stats";
import type { StudySession } from "@/lib/types";

function session(endedAt: string, minutes: number, completed = true): StudySession {
  const ended = new Date(endedAt);
  return {
    id: endedAt,
    roomId: "rainy-bedroom",
    phase: "focus",
    plannedSeconds: minutes * 60,
    elapsedSeconds: minutes * 60,
    startedAt: new Date(ended.getTime() - minutes * 60 * 1000).toISOString(),
    endedAt,
    completed,
  };
}

describe("stats", () => {
  it("counts a streak through today and ignores break-only days", () => {
    const stats = computeStats({
      sessions: [
        session("2026-06-01T15:00:00.000Z", 25),
        session("2026-06-02T15:00:00.000Z", 50),
        session("2026-06-03T15:00:00.000Z", 25),
      ],
      tasks: [{ id: "1", title: "Read", completed: true, completedAt: null, priority: null, dueOn: null, listName: null, position: 1, createdAt: "2026-06-01T00:00:00.000Z" }],
      goals: { dailyMinutes: 25, weeklyMinutes: 100 },
      now: new Date("2026-06-03T18:00:00.000Z"),
      timeZone: "UTC",
      includeAdvanced: true,
    });
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);
    expect(stats.todayMinutes).toBe(25);
    expect(stats.totalMinutes).toBe(100);
    expect(stats.completedTasks).toBe(1);
    expect(stats.averageFocusMinutes).toBe(33);
    expect(stats.heatmap).toHaveLength(119);
  });

  it("hides advanced numbers when premium is off", () => {
    const stats = computeStats({
      sessions: [session("2026-06-03T15:00:00.000Z", 25)],
      tasks: [],
      goals: { dailyMinutes: 50, weeklyMinutes: 200 },
      now: new Date("2026-06-03T18:00:00.000Z"),
      timeZone: "UTC",
      includeAdvanced: false,
    });
    expect(stats.longestStreak).toBe(0);
    expect(stats.monthMinutes).toBe(0);
    expect(stats.heatmap).toEqual([]);
    expect(stats.dailyGoalMinutes).toBeNull();
    expect(stats.currentStreak).toBe(1);
  });
});
