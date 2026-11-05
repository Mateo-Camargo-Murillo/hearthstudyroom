import { DEFAULT_PREFERENCES, type Preferences, type StudySession, type Task } from "@/lib/types";

const KEY = "hearth.guest.v1";
const TIMER_KEY = "hearth.timer.v1";

export type GuestState = {
  tasks: Task[];
  preferences: Preferences;
  sessions: StudySession[];
};

export function emptyGuest(): GuestState {
  return {
    tasks: [],
    preferences: { ...DEFAULT_PREFERENCES, soundVolumes: { ...DEFAULT_PREFERENCES.soundVolumes } },
    sessions: [],
  };
}

export function loadGuest(): GuestState {
  if (typeof window === "undefined") return emptyGuest();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyGuest();
    const parsed = JSON.parse(raw) as Partial<GuestState>;
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      preferences: { ...emptyGuest().preferences, ...(parsed.preferences ?? {}) },
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return emptyGuest();
  }
}

export function saveGuest(state: GuestState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(state));
}

export function loadTimerSnapshot<T>() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TIMER_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveTimerSnapshot(value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TIMER_KEY, JSON.stringify(value));
}
