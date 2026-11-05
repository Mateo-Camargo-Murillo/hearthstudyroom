import { isFreeRoom, resolveRoomId, ROOMS } from "@/lib/rooms";
import { isFreeSound, SOUNDS } from "@/lib/sounds";
import { DEFAULT_PREFERENCES, type Preferences, type StudyRoutine, type TimerPreset } from "@/lib/types";

const ROOM_IDS = new Set(ROOMS.map((room) => room.id));
const SOUND_IDS = new Set(SOUNDS.map((sound) => sound.id));

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function sanitizePreferences(input: unknown, premium: boolean): { preferences: Preferences; rejectedPremium: boolean } {
  const source = asRecord(input);
  const base = { ...DEFAULT_PREFERENCES };
  let rejectedPremium = false;

  const theme = source.theme;
  if (theme === "light" || theme === "dark" || theme === "system") base.theme = theme;

  const lastRoom = resolveRoomId(typeof source.lastRoom === "string" ? source.lastRoom : base.lastRoom);
  if (ROOM_IDS.has(lastRoom) && (premium || isFreeRoom(lastRoom))) base.lastRoom = lastRoom;
  else if (ROOM_IDS.has(lastRoom) && !premium) rejectedPremium = true;

  if (typeof source.timerAutoSwitch === "boolean") base.timerAutoSwitch = source.timerAutoSwitch;
  if (typeof source.notificationsEnabled === "boolean") base.notificationsEnabled = source.notificationsEnabled;

  const volumes: Record<string, number> = {};
  for (const [id, value] of Object.entries(asRecord(source.soundVolumes))) {
    if (!SOUND_IDS.has(id as never) || typeof value !== "number" || Number.isNaN(value)) continue;
    if (!premium && !isFreeSound(id)) {
      rejectedPremium = true;
      continue;
    }
    volumes[id] = clamp(value, 0, 1);
  }
  base.soundVolumes = { ...DEFAULT_PREFERENCES.soundVolumes, ...volumes };

  const requestedSounds = Array.isArray(source.activeSounds)
    ? source.activeSounds.filter((id): id is string => typeof id === "string" && SOUND_IDS.has(id as never))
    : [];
  if (!premium) {
    const free = requestedSounds.filter((id) => isFreeSound(id));
    if (requestedSounds.some((id) => !isFreeSound(id)) || requestedSounds.length > 1) rejectedPremium = true;
    base.activeSounds = free.slice(0, 1);
  } else {
    base.activeSounds = requestedSounds.slice(0, 6);
  }

  if (typeof source.masterVolume === "number" && !Number.isNaN(source.masterVolume)) {
    base.masterVolume = clamp(source.masterVolume, 0, 1);
  }

  const interval = source.longBreakInterval;
  if (typeof interval === "number" && interval !== 4) {
    if (!premium) rejectedPremium = true;
    else base.longBreakInterval = clamp(Math.round(interval), 2, 8);
  }

  base.customFocusMinutes = readCustom(source.customFocusMinutes, 1, 180, premium, () => {
    rejectedPremium = true;
  });
  base.customShortBreakMinutes = readCustom(source.customShortBreakMinutes, 1, 60, premium, () => {
    rejectedPremium = true;
  });
  base.customLongBreakMinutes = readCustom(source.customLongBreakMinutes, 1, 60, premium, () => {
    rejectedPremium = true;
  });

  if (Array.isArray(source.timerPresets) && source.timerPresets.length > 0) {
    if (!premium) rejectedPremium = true;
    else base.timerPresets = source.timerPresets.map(readPreset).filter((preset): preset is TimerPreset => preset != null).slice(0, 12);
  }

  if (source.routine != null) {
    if (!premium) rejectedPremium = true;
    else base.routine = readRoutine(source.routine);
  }

  if (Array.isArray(source.favouriteRooms) && source.favouriteRooms.length > 0) {
    if (!premium) rejectedPremium = true;
    else {
      base.favouriteRooms = source.favouriteRooms
        .filter((id): id is string => typeof id === "string" && ROOM_IDS.has(resolveRoomId(id)))
        .map((id) => resolveRoomId(id))
        .slice(0, 8);
    }
  }

  return { preferences: base, rejectedPremium };
}

function readCustom(value: unknown, min: number, max: number, premium: boolean, reject: () => void) {
  if (value == null || value === "") return null;
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  if (!premium) {
    reject();
    return null;
  }
  return clamp(Math.round(value), min, max);
}

function readPreset(value: unknown): TimerPreset | null {
  const source = asRecord(value);
  if (typeof source.name !== "string" || source.name.trim().length === 0) return null;
  const focus = numberIn(source.focusMinutes, 1, 180);
  const short = numberIn(source.shortBreakMinutes, 1, 60);
  const long = numberIn(source.longBreakMinutes, 1, 60);
  const interval = numberIn(source.longBreakInterval, 2, 8);
  if (focus == null || short == null || long == null || interval == null) return null;
  const id = typeof source.id === "string" && source.id.length > 0 ? source.id.slice(0, 80) : crypto.randomUUID();
  return {
    id,
    name: source.name.trim().slice(0, 40),
    focusMinutes: focus,
    shortBreakMinutes: short,
    longBreakMinutes: long,
    longBreakInterval: interval,
  };
}

function readRoutine(value: unknown): StudyRoutine | null {
  const source = asRecord(value);
  if (typeof source.name !== "string" || source.name.trim().length === 0) return null;
  const sessions = numberIn(source.sessions, 1, 12);
  if (sessions == null || !Array.isArray(source.days)) return null;
  const days = [...new Set(source.days.filter((day): day is number => typeof day === "number" && day >= 0 && day <= 6))].sort();
  if (days.length === 0) return null;
  const id = typeof source.id === "string" && source.id.length > 0 ? source.id.slice(0, 80) : crypto.randomUUID();
  return { id, name: source.name.trim().slice(0, 40), days, sessions };
}

function numberIn(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return clamp(Math.round(value), min, max);
}

export function timerConfigFor(preferences: Preferences, premium: boolean) {
  if (!premium) {
    return {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakInterval: 4,
      autoSwitch: preferences.timerAutoSwitch,
    };
  }
  return {
    focusMinutes: preferences.customFocusMinutes ?? 25,
    shortBreakMinutes: preferences.customShortBreakMinutes ?? 5,
    longBreakMinutes: preferences.customLongBreakMinutes ?? 15,
    longBreakInterval: preferences.longBreakInterval,
    autoSwitch: preferences.timerAutoSwitch,
  };
}
