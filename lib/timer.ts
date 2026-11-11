import type { Phase } from "@/lib/types";

export type TimerMode = "pomodoro" | "stopwatch" | "custom";

export type TimerSnapshot = {
  mode: TimerMode;
  phase: Phase;
  running: boolean;
  endsAt: number | null;
  remainingMs: number;
  /** Stopwatch time accumulated while paused. */
  elapsedMs: number;
  /** Timestamp when the current stopwatch run began. */
  runStartedAt: number | null;
  customMinutes: number;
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
    mode: "pomodoro",
    phase: "focus",
    running: false,
    endsAt: null,
    remainingMs: 0,
    elapsedMs: 0,
    runStartedAt: null,
    customMinutes: 25,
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

export function normalizeTimer(raw: Partial<TimerSnapshot> | null | undefined, config?: Partial<TimerConfig>): TimerSnapshot {
  const base = defaultTimer(config);
  if (!raw) return base;
  const mode: TimerMode = raw.mode === "stopwatch" || raw.mode === "custom" ? raw.mode : "pomodoro";
  const phase: Phase = raw.phase === "short_break" || raw.phase === "long_break" ? raw.phase : "focus";
  return {
    ...base,
    ...raw,
    mode,
    phase,
    running: Boolean(raw.running),
    endsAt: typeof raw.endsAt === "number" ? raw.endsAt : null,
    remainingMs: typeof raw.remainingMs === "number" ? Math.max(0, raw.remainingMs) : base.remainingMs,
    elapsedMs: typeof raw.elapsedMs === "number" ? Math.max(0, raw.elapsedMs) : 0,
    runStartedAt: typeof raw.runStartedAt === "number" ? raw.runStartedAt : null,
    customMinutes: clamp(raw.customMinutes, 1, 180, 25),
    cycleFocuses: typeof raw.cycleFocuses === "number" ? raw.cycleFocuses : 0,
  };
}

export function phaseDurationMs(snapshot: TimerSnapshot) {
  if (snapshot.mode === "stopwatch") return 0;
  if (snapshot.mode === "custom") return Math.round(clamp(snapshot.customMinutes, 1, 180, 25) * 60 * 1000);
  const minutes =
    snapshot.phase === "focus"
      ? snapshot.focusMinutes
      : snapshot.phase === "short_break"
        ? snapshot.shortBreakMinutes
        : snapshot.longBreakMinutes;
  return Math.round(minutes * 60 * 1000);
}

function clamp(value: number | undefined, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function readRemaining(snapshot: TimerSnapshot, now: number) {
  if (snapshot.mode === "stopwatch") return 0;
  if (!snapshot.running || snapshot.endsAt == null) return Math.max(0, snapshot.remainingMs);
  return Math.max(0, snapshot.endsAt - now);
}

export function readElapsed(snapshot: TimerSnapshot, now: number) {
  const base = Math.max(0, snapshot.elapsedMs);
  if (!snapshot.running || snapshot.runStartedAt == null) return base;
  return base + Math.max(0, now - snapshot.runStartedAt);
}

export function readClock(snapshot: TimerSnapshot, now: number) {
  return snapshot.mode === "stopwatch" ? readElapsed(snapshot, now) : readRemaining(snapshot, now);
}

export function startTimer(snapshot: TimerSnapshot, now: number): TimerSnapshot {
  if (snapshot.mode === "stopwatch") {
    return { ...snapshot, running: true, runStartedAt: now, endsAt: null };
  }
  const remaining = readRemaining(snapshot, now);
  const ms = remaining > 0 ? remaining : phaseDurationMs(snapshot);
  return { ...snapshot, running: true, remainingMs: ms, endsAt: now + ms };
}

export function pauseTimer(snapshot: TimerSnapshot, now: number): TimerSnapshot {
  if (snapshot.mode === "stopwatch") {
    return { ...snapshot, running: false, elapsedMs: readElapsed(snapshot, now), runStartedAt: null, endsAt: null };
  }
  return { ...snapshot, running: false, remainingMs: readRemaining(snapshot, now), endsAt: null };
}

export function resetTimer(snapshot: TimerSnapshot): TimerSnapshot {
  if (snapshot.mode === "stopwatch") {
    return { ...snapshot, running: false, elapsedMs: 0, runStartedAt: null, endsAt: null, remainingMs: 0 };
  }
  return { ...snapshot, running: false, endsAt: null, remainingMs: phaseDurationMs(snapshot) };
}

export function setTimerMode(snapshot: TimerSnapshot, mode: TimerMode): TimerSnapshot {
  if (snapshot.mode === mode) return snapshot;
  const parked = snapshot.running ? pauseTimer(snapshot, Date.now()) : snapshot;
  const next: TimerSnapshot = { ...parked, mode, running: false, endsAt: null, runStartedAt: null, phase: "focus" };
  next.remainingMs = phaseDurationMs(next);
  return next;
}

export function setCustomMinutes(snapshot: TimerSnapshot, minutes: number): TimerSnapshot {
  const customMinutes = clamp(minutes, 1, 180, snapshot.customMinutes);
  const next = { ...snapshot, customMinutes };
  if (next.mode === "custom" && !next.running) next.remainingMs = phaseDurationMs(next);
  return next;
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
  if (next.mode !== "pomodoro" || next.running) return next;
  const nextDuration = phaseDurationMs(next);
  if (previousDuration !== nextDuration) next.remainingMs = nextDuration;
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

/** Move to the following Pomodoro session without counting the current one as finished. */
export function skipPhase(snapshot: TimerSnapshot): TimerSnapshot {
  if (snapshot.mode !== "pomodoro") return snapshot;
  const upcoming = snapshot.phase === "focus" ? breakAfterSkippedFocus(snapshot) : nextPhase(snapshot);
  const parked: TimerSnapshot = {
    ...snapshot,
    phase: upcoming.phase,
    cycleFocuses: upcoming.cycleFocuses,
    running: false,
    endsAt: null,
    remainingMs: 0,
  };
  parked.remainingMs = phaseDurationMs(parked);
  return parked;
}

function breakAfterSkippedFocus(snapshot: TimerSnapshot): { phase: Phase; cycleFocuses: number } {
  const earned = snapshot.cycleFocuses > 0 && snapshot.cycleFocuses % snapshot.longBreakInterval === 0;
  return { phase: earned ? "long_break" : "short_break", cycleFocuses: snapshot.cycleFocuses };
}

export function completePhase(snapshot: TimerSnapshot, now: number, options?: { autoStart?: boolean }) {
  if (snapshot.mode === "custom") {
    const elapsedMs = phaseDurationMs(snapshot);
    return {
      next: resetTimer({ ...snapshot, running: false }),
      finished: {
        phase: "focus" as const,
        elapsedMs,
        startedAt: snapshot.endsAt != null ? snapshot.endsAt - elapsedMs : now - elapsedMs,
        endedAt: snapshot.endsAt ?? now,
        completed: true,
      },
    };
  }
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
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function phaseLabel(phase: Phase) {
  if (phase === "focus") return "Focus";
  if (phase === "short_break") return "Short break";
  return "Long break";
}

export function modeLabel(snapshot: TimerSnapshot) {
  if (snapshot.mode === "stopwatch") return "Stopwatch";
  if (snapshot.mode === "custom") return "Custom";
  return phaseLabel(snapshot.phase);
}
