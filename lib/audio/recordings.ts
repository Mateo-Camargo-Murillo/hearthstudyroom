import type { SoundId } from "@/lib/sounds";

export type FieldRecording = {
  id: SoundId;
  /** Public path served from public/sounds. */
  file: string;
  /** Equal-power overlap used to hide the loop point. */
  fadeSeconds: number;
  title: string;
  mixkitId: number;
  page: string;
};

/**
 * Playback gain for a field recording at a full slider, before the master
 * volume. The files are already level-matched, so this stays under 1 and
 * leaves room when several sounds play together.
 */
export const RECORDING_GAIN = 0.72;

/** Bumps the request URL so a browser cannot keep playing the previous encode. */
export const SOUND_ASSET_VERSION = "3";

export function soundUrl(file: string) {
  return `${file}?v=${SOUND_ASSET_VERSION}`;
}

export const FIELD_RECORDINGS: FieldRecording[] = [
  {
    id: "rain",
    file: "/sounds/rain.m4a",
    fadeSeconds: 1.2,
    title: "Long rain ambience",
    mixkitId: 1247,
    page: "https://mixkit.co/free-sound-effects/rain/",
  },
  {
    id: "fireplace",
    file: "/sounds/fireplace.m4a",
    fadeSeconds: 0.7,
    title: "Campfire night wind",
    mixkitId: 1736,
    page: "https://mixkit.co/free-sound-effects/fire/",
  },
  {
    id: "cafe",
    file: "/sounds/cafe.m4a",
    fadeSeconds: 1,
    title: "Restaurant crowd talking ambience",
    mixkitId: 444,
    page: "https://mixkit.co/free-sound-effects/restaurant/",
  },
  {
    id: "heavy-rain",
    file: "/sounds/heavy-rain.m4a",
    fadeSeconds: 1.2,
    title: "Heavy rain ambience",
    mixkitId: 1262,
    page: "https://mixkit.co/free-sound-effects/rain/",
  },
  {
    id: "thunderstorm",
    file: "/sounds/thunderstorm.m4a",
    fadeSeconds: 1.4,
    title: "Calm thunderstorm in the jungle",
    mixkitId: 2415,
    page: "https://mixkit.co/free-sound-effects/thunder/",
  },
  {
    id: "ocean",
    file: "/sounds/ocean.m4a",
    fadeSeconds: 1.6,
    title: "Sea coast breaking waves",
    mixkitId: 1206,
    page: "https://mixkit.co/free-sound-effects/ocean/",
  },
  {
    id: "forest",
    file: "/sounds/forest.m4a",
    fadeSeconds: 1.2,
    title: "Forest birds ambience",
    mixkitId: 1210,
    page: "https://mixkit.co/free-sound-effects/forest/",
  },
  {
    id: "wind",
    file: "/sounds/wind.m4a",
    fadeSeconds: 1.4,
    title: "Windy humming forest with birds",
    mixkitId: 1238,
    page: "https://mixkit.co/free-sound-effects/wind/",
  },
  {
    id: "keyboard",
    file: "/sounds/keyboard.m4a",
    fadeSeconds: 0.28,
    title: "Keyboard random typing",
    mixkitId: 1388,
    page: "https://mixkit.co/free-sound-effects/keyboard/",
  },
];

const BY_ID = new Map(FIELD_RECORDINGS.map((recording) => [recording.id, recording]));

export function fieldRecording(id: SoundId) {
  return BY_ID.get(id) ?? null;
}

/** Overlap a looping buffer by `fadeSeconds`, unless the file is too short to do that cleanly. */
export function loopOverlap(duration: number, fadeSeconds: number) {
  if (duration < 2.5) return { fade: 0, period: duration };
  const fade = Math.min(Math.max(fadeSeconds, 0.05), duration * 0.2);
  return { fade, period: duration - fade };
}
