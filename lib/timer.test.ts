import { describe, expect, it } from "vitest";
import { completePhase, defaultTimer, formatClock, pauseTimer, readRemaining, startTimer } from "@/lib/timer";

describe("timer", () => {
  it("counts down from the end timestamp instead of a tick count", () => {
    const now = 1_000_000;
    const running = startTimer(defaultTimer(), now);
    expect(readRemaining(running, now + 5 * 60 * 1000)).toBe(20 * 60 * 1000);
    expect(readRemaining(running, now + 25 * 60 * 1000)).toBe(0);
  });

  it("pauses without losing the remaining time", () => {
    const now = 5_000;
    const running = startTimer(defaultTimer(), now);
    const paused = pauseTimer(running, now + 90_000);
    expect(paused.running).toBe(false);
    expect(paused.endsAt).toBeNull();
    expect(readRemaining(paused, now + 10 * 60 * 1000)).toBe(25 * 60 * 1000 - 90_000);
  });

  it("moves from focus to a short break and can start it", () => {
    const now = 10_000;
    const running = startTimer(defaultTimer({ autoSwitch: true }), now);
    const done = completePhase({ ...running, endsAt: now + 25 * 60 * 1000 }, now + 25 * 60 * 1000);
    expect(done.finished.phase).toBe("focus");
    expect(done.finished.completed).toBe(true);
    expect(done.next.phase).toBe("short_break");
    expect(done.next.running).toBe(true);
    expect(formatClock(readRemaining(done.next, now + 25 * 60 * 1000))).toBe("5:00");
  });

  it("uses a long break on the fourth focus", () => {
    let snapshot = defaultTimer({ autoSwitch: false, longBreakInterval: 4 });
    for (let index = 0; index < 3; index += 1) {
      snapshot = completePhase(startTimer(snapshot, index), index + 1, { autoStart: false }).next;
      snapshot = completePhase(startTimer({ ...snapshot, phase: "short_break" }, index + 2), index + 3, { autoStart: false }).next;
    }
    const fourth = completePhase(startTimer(snapshot, 100), 200, { autoStart: false });
    expect(fourth.next.phase).toBe("long_break");
  });
});
