import { describe, expect, it } from "vitest";
import { completePhase, defaultTimer, formatClock, pauseTimer, readElapsed, readRemaining, setCustomMinutes, setTimerMode, skipPhase, startTimer } from "@/lib/timer";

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

  it("counts a stopwatch upward and ignores time spent paused", () => {
    const now = 20_000;
    const running = startTimer(setTimerMode(defaultTimer(), "stopwatch"), now);
    expect(readElapsed(running, now + 90_000)).toBe(90_000);
    const paused = pauseTimer(running, now + 90_000);
    expect(readElapsed(paused, now + 10 * 60 * 1000)).toBe(90_000);
    const again = startTimer(paused, now + 10 * 60 * 1000);
    expect(readElapsed(again, now + 10 * 60 * 1000 + 30_000)).toBe(120_000);
  });

  it("runs a custom countdown from the chosen minutes", () => {
    const custom = setCustomMinutes(setTimerMode(defaultTimer(), "custom"), 10);
    const running = startTimer(custom, 0);
    expect(readRemaining(running, 60_000)).toBe(9 * 60 * 1000);
    const done = completePhase({ ...running, endsAt: 10 * 60 * 1000 }, 10 * 60 * 1000);
    expect(done.finished.completed).toBe(true);
    expect(done.finished.elapsedMs).toBe(10 * 60 * 1000);
    expect(done.next.running).toBe(false);
    expect(formatClock(readRemaining(done.next, 10 * 60 * 1000))).toBe("10:00");
  });

  it("skips a focus into the short break without counting it", () => {
    const now = 40_000;
    const running = startTimer(defaultTimer({ focusMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20 }), now);
    const skipped = skipPhase(running);
    expect(skipped.phase).toBe("short_break");
    expect(skipped.cycleFocuses).toBe(0);
    expect(skipped.running).toBe(false);
    expect(skipped.endsAt).toBeNull();
    expect(skipped.focusMinutes).toBe(40);
    expect(formatClock(readRemaining(skipped, now + 5_000))).toBe("8:00");
  });

  it("skips a paused focus the same way", () => {
    const now = 50_000;
    const paused = pauseTimer(startTimer(defaultTimer(), now), now + 20_000);
    const skipped = skipPhase(paused);
    expect(skipped.phase).toBe("short_break");
    expect(skipped.running).toBe(false);
    expect(formatClock(skipped.remainingMs)).toBe("5:00");
  });

  it("returns to focus from a short break and from a long break", () => {
    const onBreak = skipPhase(defaultTimer());
    const afterShort = skipPhase(onBreak);
    expect(afterShort.phase).toBe("focus");
    expect(afterShort.cycleFocuses).toBe(0);
    expect(afterShort.running).toBe(false);
    expect(formatClock(afterShort.remainingMs)).toBe("25:00");

    const longBreak = { ...defaultTimer({ longBreakMinutes: 20 }), phase: "long_break" as const, cycleFocuses: 4, remainingMs: 20 * 60 * 1000 };
    const afterLong = skipPhase(startTimer(longBreak, 80_000));
    expect(afterLong.phase).toBe("focus");
    expect(afterLong.cycleFocuses).toBe(0);
    expect(afterLong.running).toBe(false);
    expect(formatClock(afterLong.remainingMs)).toBe("25:00");
  });

  it("keeps the long break for completed focuses only", () => {
    let snapshot = defaultTimer({ autoSwitch: false, longBreakInterval: 4 });
    for (let index = 0; index < 3; index += 1) {
      snapshot = completePhase(startTimer(snapshot, index), index + 1, { autoStart: false }).next;
      snapshot = completePhase(startTimer(snapshot, index + 2), index + 3, { autoStart: false }).next;
    }
    expect(snapshot.phase).toBe("focus");
    expect(snapshot.cycleFocuses).toBe(3);
    const skipped = skipPhase(startTimer(snapshot, 100));
    expect(skipped.phase).toBe("short_break");
    expect(skipped.cycleFocuses).toBe(3);
    const fourth = completePhase(startTimer(snapshot, 100), 200, { autoStart: false });
    expect(fourth.finished.completed).toBe(true);
    expect(fourth.next.phase).toBe("long_break");
    expect(fourth.next.cycleFocuses).toBe(4);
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
