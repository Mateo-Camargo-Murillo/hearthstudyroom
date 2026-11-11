export type TimeOfDay = "day" | "sunset" | "night";
export type SkyWeather = "clear" | "light" | "heavy";

export type Opening =
  | { shape: "rect"; x0: number; y0: number; x1: number; y1: number }
  | { shape: "arch"; x0: number; y0: number; x1: number; y1: number }
  | { shape: "ellipse"; cx: number; cy: number; rx: number; ry: number };

export type RoomAtmosphere = {
  native: TimeOfDay;
  /** What Clear / Light / Heavy actually draw outside this room. Sea has no rain control. */
  precip: "rain" | "snow" | "cloud" | "sea" | "still";
  labels: readonly [string, string, string];
  openings: Opening[];
  /** How strongly rain should read on this glass. Bright or narrow windows need more. */
  gain: number;
  /** Hot drinks, in painting pixels. Steam ignores the weather. */
  steam: { x: number; y: number }[];
  /** A few leaves or fireflies that belong to this place, kept inside the opening. */
  drift: "none" | "leaves" | "fireflies";
};

const RAIN_LABELS = ["Clear", "Light Rain", "Heavy Rain"] as const;

export const ATMOSPHERE: Record<string, RoomAtmosphere> = {
  "rainy-bedroom": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [{ shape: "rect", x0: 748, y0: 18, x1: 1248, y1: 408 }],
    gain: 1,
    steam: [{ x: 838, y: 494 }],
    drift: "none",
  },
  "midnight-library": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "rect", x0: 53, y0: 0, x1: 250, y1: 412 },
      { shape: "rect", x0: 335, y0: 8, x1: 484, y1: 421 },
      { shape: "rect", x0: 657, y0: 40, x1: 741, y1: 393 },
    ],
    gain: 1.35,
    steam: [],
    drift: "none",
  },
  "night-cafe": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "rect", x0: 568, y0: 108, x1: 742, y1: 358 },
      { shape: "rect", x0: 838, y0: 40, x1: 956, y1: 372 },
      { shape: "rect", x0: 968, y0: 0, x1: 1172, y1: 412 },
      { shape: "rect", x0: 1186, y0: 0, x1: 1278, y1: 400 },
    ],
    gain: 1.3,
    steam: [
      { x: 468, y: 575 },
      { x: 835, y: 585 },
    ],
    drift: "none",
  },
  "snowy-cabin": {
    native: "night",
    precip: "snow",
    labels: ["Clear", "Light Snow", "Heavy Snow"],
    openings: [
      { shape: "rect", x0: 900, y0: 60, x1: 964, y1: 154 },
      { shape: "rect", x0: 988, y0: 60, x1: 1046, y1: 154 },
      { shape: "rect", x0: 1072, y0: 60, x1: 1142, y1: 154 },
      { shape: "rect", x0: 1166, y0: 60, x1: 1260, y1: 154 },
      { shape: "rect", x0: 900, y0: 182, x1: 964, y1: 266 },
      { shape: "rect", x0: 988, y0: 182, x1: 1046, y1: 266 },
      { shape: "rect", x0: 1072, y0: 182, x1: 1142, y1: 266 },
      { shape: "rect", x0: 1166, y0: 182, x1: 1260, y1: 266 },
      { shape: "rect", x0: 900, y0: 290, x1: 964, y1: 366 },
      { shape: "rect", x0: 988, y0: 290, x1: 1046, y1: 366 },
      { shape: "rect", x0: 1072, y0: 290, x1: 1142, y1: 366 },
      { shape: "rect", x0: 1166, y0: 290, x1: 1260, y1: 366 },
    ],
    gain: 1,
    steam: [],
    drift: "none",
  },
  "japanese-garden": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [{ shape: "rect", x0: 748, y0: 42, x1: 1152, y1: 448 }],
    gain: 1.2,
    steam: [],
    drift: "leaves",
  },
  "paris-apartment": {
    native: "sunset",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "rect", x0: 168, y0: 48, x1: 392, y1: 420 },
      { shape: "rect", x0: 528, y0: 44, x1: 688, y1: 400 },
    ],
    gain: 1.4,
    steam: [],
    drift: "none",
  },
  "forest-cottage": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [{ shape: "rect", x0: 600, y0: 140, x1: 970, y1: 500 }],
    gain: 1.25,
    steam: [
      { x: 560, y: 468 },
      { x: 1100, y: 548 },
    ],
    drift: "fireflies",
  },
  "autumn-library": {
    native: "day",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "rect", x0: 28, y0: 4, x1: 200, y1: 400 },
      { shape: "rect", x0: 214, y0: 6, x1: 400, y1: 400 },
    ],
    gain: 1.45,
    steam: [],
    drift: "leaves",
  },
  "ocean-view": {
    native: "sunset",
    precip: "sea",
    labels: ["Clear", "Clear", "Clear"],
    openings: [
      { shape: "rect", x0: 508, y0: 36, x1: 642, y1: 348 },
      { shape: "rect", x0: 688, y0: 28, x1: 1148, y1: 386 },
    ],
    gain: 1.35,
    steam: [],
    drift: "none",
  },
  "midnight-observatory": {
    native: "night",
    precip: "cloud",
    openings: [{ shape: "ellipse", cx: 858, cy: 176, rx: 286, ry: 162 }],
    labels: ["Clear", "Cloudy", "Cloudy"],
    gain: 1,
    steam: [{ x: 196, y: 608 }],
    drift: "none",
  },
  "hogwarts": {
    native: "sunset",
    precip: "still",
    labels: ["Clear", "Clear", "Clear"],
    openings: [{ shape: "rect", x0: 700, y0: 16, x1: 1268, y1: 430 }],
    gain: 1,
    steam: [],
    drift: "none",
  },
};

export function atmosphereFor(roomId: string) {
  return ATMOSPHERE[roomId] ?? ATMOSPHERE["rainy-bedroom"];
}

export function lightFor(roomId: string, time: TimeOfDay | null) {
  const spec = atmosphereFor(roomId);
  const active = time ?? spec.native;
  // The cottage night painting is still a dusk forest. Grade only the view through the window.
  const exteriorShade = roomId === "forest-cottage" && active === "night" ? 0.32 : null;
  const lamp = roomId === "hogwarts" ? 0 : 1;
  return { active, lamp, shadow: 1, tint: null as string | null, veil: null as string | null, exteriorShade };
}
