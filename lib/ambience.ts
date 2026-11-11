import { atmosphereFor, type SkyWeather } from "@/lib/atmosphere";
import { getSound, type SoundId } from "@/lib/sounds";
import type { Preferences } from "@/lib/types";

export type AmbienceLayer = { id: SoundId; volume: number };

/** The sound that belongs to this room and weather when the mixer is empty. */
export function ambienceBed(roomId: string, sky: SkyWeather): AmbienceLayer | null {
  const spec = atmosphereFor(roomId);
  if (spec.precip === "rain") {
    if (sky === "clear") {
      if (roomId === "night-cafe") return { id: "cafe", volume: 0.46 };
      return null;
    }
    return { id: sky === "heavy" ? "heavy-rain" : "rain", volume: sky === "heavy" ? 0.4 : 0.32 };
  }
  if (spec.precip === "snow") {
    if (sky === "clear") return { id: "fireplace", volume: 0.42 };
    return { id: "wind", volume: sky === "heavy" ? 0.56 : 0.4 };
  }
  if (spec.precip === "sea") return { id: "ocean", volume: 0.34 };
  if (spec.precip === "still") return { id: "wind", volume: 0.18 };
  return { id: "wind", volume: sky === "heavy" ? 0.34 : 0.2 };
}

export function mixerSounds(preferences: Preferences, premium: boolean): AmbienceLayer[] {
  return preferences.activeSounds
    .map((id) => getSound(id))
    .filter((sound): sound is NonNullable<typeof sound> => Boolean(sound))
    .filter((sound) => premium || !sound.premium)
    .slice(0, premium ? 6 : 1)
    .map((sound) => ({ id: sound.id, volume: preferences.soundVolumes[sound.id] ?? 0.5 }));
}

export function layersFor(
  roomId: string,
  sky: SkyWeather,
  preferences: Preferences,
  premium: boolean,
  ambienceEnabled: boolean,
): AmbienceLayer[] {
  const chosen = mixerSounds(preferences, premium);
  if (chosen.length > 0) return chosen;
  if (!ambienceEnabled) return [];
  const bed = ambienceBed(roomId, sky);
  return bed ? [bed] : [];
}
