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
  { id: "rain", name: "Rain", description: "A long recording of rain, with the quieter stretches left intact.", premium: false },
  { id: "fireplace", name: "Fireplace", description: "A real campfire: low flame and the odd pop.", premium: false },
  { id: "cafe", name: "Café ambience", description: "A restaurant room, heard from across the floor.", premium: false },
  { id: "heavy-rain", name: "Heavy rain", description: "A dense downpour, turned down so it sits with the other beds.", premium: true },
  { id: "thunderstorm", name: "Thunderstorm", description: "Rain with distant thunder, the loudest cracks held back.", premium: true },
  { id: "ocean", name: "Ocean waves", description: "Waves breaking and pulling back on a coast.", premium: true },
  { id: "forest", name: "Forest birds", description: "A quiet wood with occasional birds.", premium: true },
  { id: "wind", name: "Wind", description: "Wind in a forest, with a few distant birds.", premium: true },
  { id: "keyboard", name: "Keyboard typing", description: "Someone typing, with real pauses.", premium: true },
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
