export type MusicTrack = {
  id: string;
  title: string;
  category: string;
  src: string;
};

/**
 * Licensed music only. This list stays empty until audio files with
 * commercial rights are added under public/music and referenced here.
 * Do not put unlicensed tracks in this array.
 */
export const TRACKS: MusicTrack[] = [];

export const MUSIC_CATEGORIES = [
  "Rainy Night Lo-Fi",
  "Cozy Café Jazz",
  "Midnight Study Beats",
  "Dreamy Piano",
  "Dark Academia Instrumentals",
  "Peaceful Ambient Music",
] as const;
