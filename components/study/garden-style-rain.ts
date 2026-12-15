import type { TimeOfDay } from "@/lib/atmosphere";

const IMAGE_W = 1280;
const IMAGE_H = 720;

/** Exact drop fields used by Japanese Garden rain. */
export type GardenStyleDrop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  alpha: number;
  lean: number;
  gate: number;
  layer: 0 | 1 | 2;
};

export type RainPlacement = {
  /** Place a drop for its first frame or after recycling. */
  place: (drop: GardenStyleDrop) => void;
  /** True when the drop should recycle. */
  outOfBounds: (drop: GardenStyleDrop) => boolean;
};

/** Garden doorway area in plate pixels — used to scale density for other rooms. */
export const GARDEN_RAIN_AREA = 576 * 403;
export const GARDEN_RAIN_COUNTS = { far: 520, mid: 220, near: 72 } as const;

function makeDrop(layer: 0 | 1 | 2): GardenStyleDrop {
  const far = layer === 0;
  const near = layer === 2;
  const wind = far ? 0.11 : near ? 0.22 : 0.16;
  return {
    x: 0,
    y: 0,
    speed: far ? 150 + Math.random() * 80 : near ? 320 + Math.random() * 130 : 210 + Math.random() * 90,
    length: far ? 18 + Math.random() * 14 : near ? 40 + Math.random() * 22 : 26 + Math.random() * 16,
    width: far ? 0.38 + Math.random() * 0.14 : near ? 0.62 + Math.random() * 0.22 : 0.46 + Math.random() * 0.16,
    alpha: far ? 0.14 + Math.random() * 0.08 : near ? 0.24 + Math.random() * 0.1 : 0.18 + Math.random() * 0.08,
    lean: wind + (Math.random() - 0.5) * 0.05,
    gate: Math.random(),
    layer,
  };
}

/**
 * Seed the same length / thickness / opacity / speed / lean as Japanese Garden,
 * with layer counts scaled by outdoor area (never stretched).
 */
export function seedGardenStyleRain(area: number, placement: RainPlacement): GardenStyleDrop[] {
  const scale = Math.max(0.35, Math.min(1.35, area / GARDEN_RAIN_AREA));
  const drops: GardenStyleDrop[] = [];
  const add = (count: number, layer: 0 | 1 | 2) => {
    const n = Math.max(1, Math.round(count * scale));
    for (let i = 0; i < n; i += 1) {
      const drop = makeDrop(layer);
      placement.place(drop);
      drops.push(drop);
    }
  };
  add(GARDEN_RAIN_COUNTS.far, 0);
  add(GARDEN_RAIN_COUNTS.mid, 1);
  add(GARDEN_RAIN_COUNTS.near, 2);
  return drops;
}

function dropVisible(drop: GardenStyleDrop, heavy: boolean) {
  if (heavy) return true;
  if (drop.layer === 2) return drop.gate < 0.22;
  if (drop.layer === 1) return drop.gate < 0.46;
  return drop.gate < 0.52;
}

/** Same ink as gardenRainInk. */
function rainInk(time: TimeOfDay) {
  if (time === "day") return "36, 52, 68";
  if (time === "sunset") return "72, 54, 64";
  return "170, 188, 208";
}

const layers = new Map<string, HTMLCanvasElement>();

function rainLayer(key: string) {
  let canvas = layers.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = IMAGE_W;
    canvas.height = IMAGE_H;
    layers.set(key, canvas);
  }
  const ink = canvas.getContext("2d");
  if (!ink) return null;
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.globalAlpha = 1;
  ink.globalCompositeOperation = "source-over";
  ink.filter = "none";
  ink.clearRect(0, 0, IMAGE_W, IMAGE_H);
  return ink;
}

/**
 * Same draw path as drawGardenRain: tapered gradient streaks and soft blur.
 * Optional mask keeps softened rain behind frames / curtains / furniture.
 */
export function drawGardenStyleRain(
  pen: CanvasRenderingContext2D,
  drops: GardenStyleDrop[],
  placement: RainPlacement,
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
  options?: { layerKey?: string; mask?: HTMLCanvasElement | null },
) {
  const heavy = amount > 0.7;
  const gust = Math.sin(seconds * 0.17) * (heavy ? 0.03 : 0.012);
  const ink = rainLayer(options?.layerKey ?? "garden");
  if (!ink) return;
  ink.lineCap = "round";
  const rgb = rainInk(time);
  for (const drop of drops) {
    if (!dropVisible(drop, heavy)) continue;
    const speed = drop.speed * (heavy ? 1.4 : 0.84);
    const lean = drop.lean * (heavy ? 1.4 : 1) + gust;
    drop.y += speed * dt;
    drop.x += speed * dt * lean;
    if (placement.outOfBounds(drop)) placement.place(drop);
    const len = drop.length * (heavy ? 1.22 : 0.86);
    const x1 = drop.x;
    const y1 = drop.y;
    const x0 = x1 - lean * len;
    const y0 = y1 - len;
    const depth = drop.layer === 0 ? 0.7 : drop.layer === 2 ? 1 : 0.84;
    const alpha = Math.min(time === "night" ? 0.26 : 0.42, drop.alpha * depth * (heavy ? 1.05 : 0.82));
    const shade = ink.createLinearGradient(x0, y0, x1, y1);
    shade.addColorStop(0, `rgba(${rgb}, 0)`);
    shade.addColorStop(0.14, `rgba(${rgb}, ${(alpha * 0.55).toFixed(3)})`);
    shade.addColorStop(0.55, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    shade.addColorStop(0.9, `rgba(${rgb}, ${(alpha * 0.8).toFixed(3)})`);
    shade.addColorStop(1, `rgba(${rgb}, ${(alpha * 0.25).toFixed(3)})`);
    ink.strokeStyle = shade;
    ink.lineWidth = drop.width;
    ink.beginPath();
    ink.moveTo(x0, y0);
    ink.lineTo(x1, y1);
    ink.stroke();
  }

  if (options?.mask) {
    const soft = rainLayer(`${options.layerKey ?? "garden"}-soft`);
    if (!soft) return;
    soft.filter = heavy ? "blur(0.6px)" : "blur(0.75px)";
    soft.drawImage(ink.canvas, 0, 0);
    soft.filter = "none";
    soft.globalCompositeOperation = "destination-in";
    soft.drawImage(options.mask, 0, 0);
    soft.globalCompositeOperation = "source-over";
    pen.drawImage(soft.canvas, 0, 0);
    return;
  }

  pen.save();
  pen.filter = heavy ? "blur(0.6px)" : "blur(0.75px)";
  pen.drawImage(ink.canvas, 0, 0);
  pen.filter = "none";
  pen.restore();
}
