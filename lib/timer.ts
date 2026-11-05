import type { Phase } from "@/lib/types";

export type TimerSnapshot = {
  phase: Phase;
  running: boolean;
  endsAt: number | null;
  remainingMs: number;
  cycleFocuses: number;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoSwitch: boolean;
};

export type TimerConfig = {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoSwitch: boolean;
};

export function defaultTimer(config?: Partial<TimerConfig>): TimerSnapshot {
  const snapshot: TimerSnapshot = {
    phase: "focus",
    running: false,
    endsAt: null,
    remainingMs: 0,
    cycleFocuses: 0,
    focusMinutes: config?.focusMinutes ?? 25,
    shortBreakMinutes: config?.shortBreakMinutes ?? 5,
    longBreakMinutes: config?.longBreakMinutes ?? 15,
    longBreakInterval: config?.longBreakInterval ?? 4,
    autoSwitch: config?.autoSwitch ?? true,
  };
  snapshot.remainingMs = phaseDurationMs(snapshot);
  return snapshot;
}

export function phaseDurationMs(snapshot: TimerSnapshot) {
  const minutes =
    snapshot.phase === "focus"
      ? snapshot.focusMinutes
      : snapshot.phase === "short_break"
        ? snapshot.shortBreakMinutes
        : snapshot.longBreakMinutes;
  return Math.round(minutes * 60 * 1000);
}

export function readRemaining(snapshot: TimerSnapshot, now: number) {
  if (!snapshot.running || snapshot.endsAt == null) return Math.max(0, snapshot.remainingMs);
  return Math.max(0, snapshot.endsAt - now);
}

export function startTimer(snapshot: TimerSnapshot, now: number): TimerSnapshot {
  const remaining = readRemaining(snapshot, now);
  const ms = remaining > 0 ? remaining : phaseDurationMs(snapshot);
  return { ...snapshot, running: true, remainingMs: ms, endsAt: now + ms };
}

export function pauseTimer(snapshot: TimerSnapshot, now: number): TimerSnapshot {
  return { ...snapshot, running: false, remainingMs: readRemaining(snapshot, now), endsAt: null };
}

export function resetTimer(snapshot: TimerSnapshot): TimerSnapshot {
  return { ...snapshot, running: false, endsAt: null, remainingMs: phaseDurationMs(snapshot) };
}

export function applyConfig(snapshot: TimerSnapshot, config: TimerConfig): TimerSnapshot {
  const previousDuration = phaseDurationMs(snapshot);
  const next: TimerSnapshot = {
    ...snapshot,
    focusMinutes: config.focusMinutes,
    shortBreakMinutes: config.shortBreakMinutes,
    longBreakMinutes: config.longBreakMinutes,
    longBreakInterval: config.longBreakInterval,
    autoSwitch: config.autoSwitch,
  };
  const nextDuration = phaseDurationMs(next);
  if (!next.running && previousDuration !== nextDuration) next.remainingMs = nextDuration;
  return next;
}

export function nextPhase(snapshot: TimerSnapshot): { phase: Phase; cycleFocuses: number } {
  if (snapshot.phase === "focus") {
    const cycleFocuses = snapshot.cycleFocuses + 1;
    const phase: Phase = cycleFocuses % snapshot.longBreakInterval === 0 ? "long_break" : "short_break";
    return { phase, cycleFocuses };
  }
  if (snapshot.phase === "long_break") return { phase: "focus", cycleFocuses: 0 };
  return { phase: "focus", cycleFocuses: snapshot.cycleFocuses };
}

export function completePhase(snapshot: TimerSnapshot, now: number, options?: { autoStart?: boolean }) {
  const elapsedMs = phaseDurationMs(snapshot);
  const startedAt = snapshot.endsAt != null ? snapshot.endsAt - elapsedMs : now - elapsedMs;
  const endedAt = snapshot.endsAt ?? now;
  const upcoming = nextPhase(snapshot);
  const autoStart = options?.autoStart ?? snapshot.autoSwitch;
  const parked: TimerSnapshot = {
    ...snapshot,
    phase: upcoming.phase,
    cycleFocuses: upcoming.cycleFocuses,
    running: false,
    endsAt: null,
    remainingMs: 0,
  };
  parked.remainingMs = phaseDurationMs(parked);
  const next = autoStart ? startTimer(parked, now) : parked;
  return {
    next,
    finished: {
      phase: snapshot.phase,
      elapsedMs,
      startedAt,
      endedAt,
      completed: true,
    },
  };
}

export function formatClock(ms: number) {
  const safe = Math.max(0, ms);
  const totalSeconds = safe === 0 ? 0 : Math.ceil(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function phaseLabel(phase: Phase) {
  if (phase === "focus") return "Focus";
  if (phase === "short_break") return "Short break";
  return "Long break";
}
