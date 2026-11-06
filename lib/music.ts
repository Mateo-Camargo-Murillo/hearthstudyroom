export type MusicId =
  | "rainy-lofi"
  | "cafe-jazz"
  | "midnight-beats"
  | "dreamy-piano"
  | "dark-academia"
  | "peaceful-ambient";

export type MusicPiece = {
  id: MusicId;
  title: string;
  description: string;
};

/** Original pieces generated in the browser. These are not recordings of other people's songs. */
export const MUSIC_PIECES: MusicPiece[] = [
  { id: "rainy-lofi", title: "Rainy Night Lo-Fi", description: "Slow keys, a soft kick, and a dusty hat." },
  { id: "cafe-jazz", title: "Cozy Café Jazz", description: "A swung walk under seventh chords." },
  { id: "midnight-beats", title: "Midnight Study Beats", description: "A quiet boom-bap loop in a minor glow." },
  { id: "dreamy-piano", title: "Dreamy Piano", description: "Broken chords and no drums." },
  { id: "dark-academia", title: "Dark Academia", description: "Low strings and a spare piano." },
  { id: "peaceful-ambient", title: "Peaceful Ambient", description: "Long pads with almost no pulse." },
];

export function isMusicId(value: string | null): value is MusicId {
  return MUSIC_PIECES.some((piece) => piece.id === value);
}
