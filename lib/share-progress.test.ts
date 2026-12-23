import { describe, expect, it } from "vitest";
import { buildShareCardModel, formatShareMinutes } from "@/lib/share-progress";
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

describe("share progress", () => {
  it("formats minutes for the card", () => {
    expect(formatShareMinutes(40)).toBe("40 min");
    expect(formatShareMinutes(120)).toBe("2h");
    expect(formatShareMinutes(135)).toBe("2h 15m");
  });

  it("scopes minutes and sessions to the selected period", () => {
    const model = buildShareCardModel({
      sessions: [
        session("2026-06-01T15:00:00.000Z", 25),
        session("2026-06-03T15:00:00.000Z", 50),
        session("2026-06-03T18:00:00.000Z", 25),
      ],
      tasks: [],
      goals: { dailyMinutes: null, weeklyMinutes: null },
      timeZone: "UTC",
      period: "today",
      format: "square",
      showName: true,
      displayName: "Mateo",
      now: new Date("2026-06-03T20:00:00.000Z"),
    });
    expect(model.minutes).toBe(75);
    expect(model.completedSessions).toBe(2);
    expect(model.displayName).toBe("Mateo");
    expect(model.periodLabel).toBe("Today");
  });

  it("hides the name when the toggle is off", () => {
    const model = buildShareCardModel({
      sessions: [session("2026-06-03T15:00:00.000Z", 25)],
      tasks: [],
      goals: { dailyMinutes: null, weeklyMinutes: null },
      timeZone: "UTC",
      period: "all",
      format: "story",
      showName: false,
      displayName: "Mateo",
      now: new Date("2026-06-03T20:00:00.000Z"),
    });
    expect(model.displayName).toBeNull();
    expect(model.format).toBe("story");
  });
});
