export type TimeOfDay = "day" | "sunset" | "night";
export type SkyWeather = "clear" | "light" | "heavy";

export type Opening =
  | { shape: "rect"; x0: number; y0: number; x1: number; y1: number }
  | { shape: "arch"; x0: number; y0: number; x1: number; y1: number }
  | { shape: "ellipse"; cx: number; cy: number; rx: number; ry: number };

export type RoomAtmosphere = {
  native: TimeOfDay;
  /** What Clear / Light / Heavy actually draw outside this room. */
  precip: "rain" | "snow" | "cloud";
  labels: readonly [string, string, string];
  openings: Opening[];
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
    steam: [{ x: 838, y: 494 }],
    drift: "none",
  },
  "midnight-library": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "arch", x0: 108, y0: 8, x1: 248, y1: 368 },
      { shape: "arch", x0: 336, y0: 12, x1: 460, y1: 430 },
      { shape: "arch", x0: 658, y0: 48, x1: 742, y1: 376 },
    ],
    steam: [],
    drift: "none",
  },
  "night-cafe": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "rect", x0: 760, y0: 118, x1: 930, y1: 390 },
      { shape: "rect", x0: 980, y0: 78, x1: 1236, y1: 400 },
    ],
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
    openings: [{ shape: "rect", x0: 908, y0: 158, x1: 1168, y1: 392 }],
    steam: [],
    drift: "none",
  },
  "japanese-garden": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [{ shape: "rect", x0: 720, y0: 72, x1: 1188, y1: 430 }],
    steam: [],
    drift: "leaves",
  },
  "paris-apartment": {
    native: "sunset",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [
      { shape: "rect", x0: 70, y0: 70, x1: 280, y1: 360 },
      { shape: "rect", x0: 350, y0: 60, x1: 610, y1: 340 },
    ],
    steam: [],
    drift: "none",
  },
  "forest-cottage": {
    native: "night",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [{ shape: "rect", x0: 500, y0: 188, x1: 800, y1: 400 }],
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
      { shape: "rect", x0: 24, y0: 16, x1: 196, y1: 360 },
      { shape: "rect", x0: 208, y0: 28, x1: 392, y1: 372 },
    ],
    steam: [],
    drift: "leaves",
  },
  "ocean-view": {
    native: "sunset",
    precip: "rain",
    labels: RAIN_LABELS,
    openings: [{ shape: "rect", x0: 430, y0: 28, x1: 990, y1: 340 }],
    steam: [],
    drift: "none",
  },
  "midnight-observatory": {
    native: "night",
    precip: "cloud",
    labels: ["Clear", "Light Cloud", "Heavy Cloud"],
    openings: [{ shape: "ellipse", cx: 860, cy: 200, rx: 290, ry: 188 }],
    steam: [{ x: 196, y: 608 }],
    drift: "none",
  },
};

export function atmosphereFor(roomId: string) {
  return ATMOSPHERE[roomId] ?? ATMOSPHERE["rainy-bedroom"];
}

export function lightFor(roomId: string, time: TimeOfDay | null) {
  const spec = atmosphereFor(roomId);
  const active = time ?? spec.native;
  if (active === spec.native) return { active, lamp: 1, shadow: 1, tint: null as string | null, veil: null as string | null };
  if (active === "day") {
    return { active, lamp: 0.34, shadow: 0.4, tint: "rgba(255, 246, 226, 0.22)", veil: "rgba(255, 236, 210, 0.05)" };
  }
  if (active === "sunset") {
    return { active, lamp: 0.92, shadow: 0.66, tint: "rgba(214, 104, 42, 0.2)", veil: "rgba(120, 48, 16, 0.06)" };
  }
  return { active, lamp: 1, shadow: 1, tint: "rgba(6, 12, 32, 0.48)", veil: "rgba(4, 8, 20, 0.2)" };
}
