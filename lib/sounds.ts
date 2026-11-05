export type SoundId =
  | "rain"
  | "fireplace"
  | "cafe"
  | "heavy-rain"
  | "thunderstorm"
  | "ocean"
  | "forest"
  | "wind"
  | "keyboard"
  | "white-noise"
  | "brown-noise";

export type SoundDefinition = {
  id: SoundId;
  name: string;
  description: string;
  premium: boolean;
};

export const SOUNDS: SoundDefinition[] = [
  { id: "rain", name: "Rain", description: "Steady rain on a window.", premium: false },
  { id: "fireplace", name: "Fireplace", description: "A low fire and the occasional crack.", premium: false },
  { id: "cafe", name: "Café ambience", description: "A soft room tone, cups, and distance.", premium: false },
  { id: "heavy-rain", name: "Heavy rain", description: "A thicker downpour.", premium: true },
  { id: "thunderstorm", name: "Thunderstorm", description: "Rain with far-off thunder.", premium: true },
  { id: "ocean", name: "Ocean waves", description: "A slow wash and retreat.", premium: true },
  { id: "forest", name: "Forest birds", description: "Sparse calls over a green hush.", premium: true },
  { id: "wind", name: "Wind", description: "Air moving past the eaves.", premium: true },
  { id: "keyboard", name: "Keyboard typing", description: "An irregular, quiet click.", premium: true },
  { id: "white-noise", name: "White noise", description: "An even hiss for covering the room.", premium: true },
  { id: "brown-noise", name: "Brown noise", description: "A deeper, softer mask.", premium: true },
];

export const FREE_SOUND_IDS = SOUNDS.filter((sound) => !sound.premium).map((sound) => sound.id);

export function getSound(id: string) {
  return SOUNDS.find((sound) => sound.id === id) ?? null;
}

export function isFreeSound(id: string) {
  return FREE_SOUND_IDS.includes(id as SoundId);
}
