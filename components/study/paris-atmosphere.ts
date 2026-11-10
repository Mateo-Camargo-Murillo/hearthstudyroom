import { drawGlassDrop } from "@/components/study/glass-drop";
import type { SkyWeather, TimeOfDay } from "@/lib/atmosphere";

const IMAGE_W = 1280;
const IMAGE_H = 720;

/**
 * Openings in the day plate, in 1280×720 space.
 * Order is the left casement, the open left view, the inward door,
 * the center doorway, and the right door.
 */
const PARIS_VIEWS: readonly (readonly [number, number, number, number])[] = [
  [118, 16, 198, 420],
  [200, 0, 388, 445],
  [420, 36, 472, 390],
  [562, 36, 694, 430],
  [728, 96, 776, 370],
];

const PARIS_SKY: readonly (readonly [number, number, number, number])[] = [
  [118, 0, 198, 260],
  [200, 0, 388, 280],
  [420, 30, 472, 210],
  [562, 40, 694, 300],
  [728, 90, 776, 260],
];

const PARIS_GLASS: readonly (readonly [number, number, number, number])[] = [
  [122, 18, 198, 415],
  [422, 44, 470, 380],
  [730, 108, 774, 360],
];

type Box = readonly [number, number, number, number];

export type ParisMasks = {
  outdoor: HTMLCanvasElement;
  sky: HTMLCanvasElement;
  glass: HTMLCanvasElement;
  glassHits: Uint8Array;
};

type ParisDrop = {
  box: number;
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  alpha: number;
  lean: number;
  gate: number;
  bow: number;
  layer: 0 | 1 | 2;
};

type ParisBead = {
  x: number;
  y: number;
  speed: number;
  size: number;
  sway: number;
  gate: number;
};

type ParisCloud = {
  sprite: number;
  x: number;
  y: number;
  speed: number;
  scale: number;
  alpha: number;
  bob: number;
  heavyOnly: boolean;
};

export type ParisLife = {
  masks: ParisMasks;
  drops: ParisDrop[];
  beads: ParisBead[];
  clouds: ParisCloud[];
  sprites: Partial<Record<TimeOfDay, HTMLCanvasElement[]>>;
};

function inBox(boxes: readonly Box[], x: number, y: number) {
  return boxes.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
}

function isSky(red: number, green: number, blue: number) {
  if (blue > red + 8 && blue > 150 && green > 120) return true;
  const lum = (red + green + blue) / 3;
  return lum > 220 && Math.abs(red - blue) < 25 && blue > red - 5;
}

/** Cream window frames. Distant chimneys are greyer and stay in the rain. */
function isFrameWood(red: number, green: number, blue: number) {
  return red > 188 && green > 165 && blue > 145 && blue < red - 16 && Math.abs(red - green) < 32;
}

/** Brown rails on the sashes only, so balcony stone is left alone. */
function isMullion(x: number, red: number, green: number, blue: number) {
  const sash = (x >= 118 && x < 200) || (x >= 400 && x < 500) || (x >= 708 && x < 790);
  if (!sash) return false;
  return red > 100 && red < 185 && green > 70 && green < 155 && blue < 120 && red > green + 15 && red > blue + 28;
}

function isLamp(x: number, y: number, red: number, green: number, blue: number) {
  return y > 418 && x > 240 && x < 520 && red > 190 && green > 130 && blue < 170 && red > blue + 40;
}

function isPaleGlass(red: number, green: number, blue: number) {
  const lum = (red + green + blue) / 3;
  return lum > 175 && blue + 8 >= red && !isFrameWood(red, green, blue);
}

function erode(alpha: Uint8Array) {
  const next = alpha.slice();
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 1; x < IMAGE_W - 1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!alpha[index]) continue;
      if (!alpha[index - 1] || !alpha[index + 1] || !alpha[index - IMAGE_W] || !alpha[index + IMAGE_W]) next[index] = 0;
    }
  }
  return next;
}

function maskCanvas(alpha: Uint8Array, blur = 0) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const image = pen.createImageData(IMAGE_W, IMAGE_H);
  for (let index = 0; index < alpha.length; index += 1) {
    if (!alpha[index]) continue;
    const offset = index * 4;
    image.data[offset] = 255;
    image.data[offset + 1] = 255;
    image.data[offset + 2] = 255;
    image.data[offset + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
  if (blur <= 0) return canvas;
  const soft = document.createElement("canvas");
  soft.width = IMAGE_W;
  soft.height = IMAGE_H;
  const ink = soft.getContext("2d");
  if (!ink) return canvas;
  ink.filter = `blur(${blur}px)`;
  ink.drawImage(canvas, 0, 0);
  return soft;
}

export async function buildParisMasks(): Promise<ParisMasks | null> {
  const image = new Image();
  image.src = "/rooms/paris-apartment-day.jpg";
  try {
    await image.decode();
  } catch {
    return null;
  }
  const sample = document.createElement("canvas");
  sample.width = IMAGE_W;
  sample.height = IMAGE_H;
  const pen = sample.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const pixels = pen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  const outdoor = new Uint8Array(IMAGE_W * IMAGE_H);
  const sky = new Uint8Array(IMAGE_W * IMAGE_H);
  const glass = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const index = y * IMAGE_W + x;
      if (inBox(PARIS_SKY, x, y) && isSky(red, green, blue)) sky[index] = 1;
      if (isLamp(x, y, red, green, blue) || isFrameWood(red, green, blue) || isMullion(x, red, green, blue)) continue;
      if (!inBox(PARIS_VIEWS, x, y)) continue;
      outdoor[index] = 1;
      if (inBox(PARIS_GLASS, x, y) && (isSky(red, green, blue) || isPaleGlass(red, green, blue))) glass[index] = 1;
    }
  }
  const glassHits = erode(glass);
  return {
    outdoor: maskCanvas(erode(outdoor)),
    sky: maskCanvas(erode(sky), 0.8),
    glass: maskCanvas(glassHits),
    glassHits,
  };
}

const VIEW_WEIGHTS = PARIS_VIEWS.map(([x0, y0, x1, y1]) => Math.max(1, (x1 - x0) * (y1 - y0)));
const VIEW_WEIGHT_TOTAL = VIEW_WEIGHTS.reduce((sum, weight) => sum + weight, 0);

function pickView() {
  let roll = Math.random() * VIEW_WEIGHT_TOTAL;
  for (let index = 0; index < PARIS_VIEWS.length; index += 1) {
    roll -= VIEW_WEIGHTS[index];
    if (roll <= 0) return index;
  }
  return PARIS_VIEWS.length - 1;
}

function seedDrops(): ParisDrop[] {
  const drops: ParisDrop[] = [];
  const add = (count: number, layer: 0 | 1 | 2) => {
    for (let i = 0; i < count; i += 1) {
      const far = layer === 0;
      const near = layer === 2;
      const wind = far ? 0.09 : near ? 0.2 : 0.14;
      const box = pickView();
      const [x0, y0, x1, y1] = PARIS_VIEWS[box];
      drops.push({
        box,
        x: x0 + Math.random() * (x1 - x0),
        y: y0 + Math.random() * (y1 - y0),
        speed: far ? 160 + Math.random() * 70 : near ? 360 + Math.random() * 110 : 240 + Math.random() * 80,
        length: far ? 28 + Math.random() * 20 : near ? 64 + Math.random() * 34 : 42 + Math.random() * 24,
        width: far ? 0.85 + Math.random() * 0.3 : near ? 1.45 + Math.random() * 0.55 : 1.1 + Math.random() * 0.4,
        alpha: far ? 0.18 + Math.random() * 0.08 : near ? 0.34 + Math.random() * 0.1 : 0.26 + Math.random() * 0.09,
        lean: wind + (Math.random() - 0.5) * 0.07,
        gate: Math.random(),
        bow: (Math.random() - 0.5) * (far ? 1.4 : 3.4),
        layer,
      });
    }
  };
  add(640, 0);
  add(280, 1);
  add(84, 2);
  return drops;
}

function seedBeads(hits: Uint8Array): ParisBead[] {
  const beads: ParisBead[] = [];
  let guard = 0;
  while (beads.length < 26 && guard < 700) {
    guard += 1;
    const box = PARIS_GLASS[Math.floor(Math.random() * PARIS_GLASS.length)];
    const x = Math.floor(box[0] + Math.random() * (box[2] - box[0]));
    const y = Math.floor(box[1] + Math.random() * (box[3] - box[1]));
    if (!hits[y * IMAGE_W + x]) continue;
    beads.push({
      x,
      y,
      speed: 14 + Math.random() * 20,
      size: 1.8 + Math.random() * 1.5,
      sway: Math.random() * Math.PI * 2,
      gate: Math.random(),
    });
  }
  return beads;
}

function seedClouds(): ParisCloud[] {
  const specs: Array<Omit<ParisCloud, "x">> = [
    { sprite: 0, y: 8, speed: 6.5, scale: 0.78, alpha: 0.5, bob: 0.4, heavyOnly: false },
    { sprite: 1, y: 46, speed: 10, scale: 0.7, alpha: 0.46, bob: 1.3, heavyOnly: false },
    { sprite: 2, y: 18, speed: 13, scale: 0.64, alpha: 0.42, bob: 2.1, heavyOnly: false },
    { sprite: 3, y: 2, speed: 8, scale: 1.15, alpha: 0.72, bob: 0.6, heavyOnly: true },
    { sprite: 4, y: 34, speed: 15, scale: 1.05, alpha: 0.68, bob: 1.7, heavyOnly: true },
    { sprite: 5, y: 70, speed: 11, scale: 1.22, alpha: 0.74, bob: 2.4, heavyOnly: true },
    { sprite: 0, y: 56, speed: 18, scale: 0.92, alpha: 0.64, bob: 0.9, heavyOnly: true },
    { sprite: 2, y: 12, speed: 7.2, scale: 1.32, alpha: 0.58, bob: 1.5, heavyOnly: true },
    { sprite: 4, y: 86, speed: 12.5, scale: 1.08, alpha: 0.66, bob: 2.8, heavyOnly: true },
  ];
  return specs.map((cloud, index) => ({
    ...cloud,
    x: -80 + index * 145,
  }));
}

type CloudTone = { core: string; mid: string; shadow: string; strength: number };

function cloudTone(time: TimeOfDay): CloudTone {
  if (time === "day") {
    return { core: "255, 255, 255", mid: "228, 236, 244", shadow: "168, 188, 208", strength: 0.88 };
  }
  if (time === "sunset") {
    return { core: "255, 224, 210", mid: "228, 164, 162", shadow: "156, 108, 142", strength: 0.84 };
  }
  return { core: "176, 196, 222", mid: "48, 66, 104", shadow: "16, 26, 52", strength: 0.78 };
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function puff(
  pen: CanvasRenderingContext2D,
  tone: string,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
) {
  const grad = pen.createRadialGradient(x, y - ry * 0.2, rx * 0.05, x, y, Math.max(rx, ry));
  grad.addColorStop(0, `rgba(${tone}, ${alpha})`);
  grad.addColorStop(0.55, `rgba(${tone}, ${alpha * 0.55})`);
  grad.addColorStop(1, `rgba(${tone}, 0)`);
  pen.fillStyle = grad;
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  pen.fill();
}

function paintCloudSprite(time: TimeOfDay, variant: number) {
  const width = 320 + variant * 22;
  const height = 132;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const tone = cloudTone(time);
  const rand = mulberry32(40 + variant * 17 + (time === "night" ? 3 : time === "sunset" ? 2 : 1));
  puff(pen, tone.shadow, width * 0.5, height * 0.7, width * 0.36, height * 0.2, tone.strength * 0.3);
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const along = i / (count - 1);
    const rise = Math.sin(along * Math.PI);
    const px = width * (0.1 + along * 0.8) + (rand() - 0.5) * 16;
    const py = height * (0.58 - rise * 0.2) + (rand() - 0.5) * 6;
    const rx = width * (0.12 + rand() * 0.04);
    const ry = height * (0.22 + rand() * 0.05);
    puff(pen, tone.mid, px, py, rx, ry, tone.strength * 0.52);
    if (rise > 0.55) {
      puff(pen, tone.core, px - rx * 0.08, py - ry * 0.22, rx * 0.48, ry * 0.4, tone.strength * (time === "night" ? 0.3 : 0.58));
    }
  }
  return canvas;
}

function spritesFor(life: ParisLife, time: TimeOfDay) {
  const cached = life.sprites[time];
  if (cached) return cached;
  const sprites = [0, 1, 2, 3, 4, 5].map((variant) => paintCloudSprite(time, variant));
  life.sprites[time] = sprites;
  return sprites;
}

export function createParisLife(masks: ParisMasks): ParisLife {
  return {
    masks,
    drops: seedDrops(),
    beads: seedBeads(masks.glassHits),
    clouds: seedClouds(),
    sprites: {},
  };
}

const scratch: HTMLCanvasElement[] = [];
let scratchUsed = 0;

function leaseLayer() {
  const layer = scratch[scratchUsed] ?? document.createElement("canvas");
  if (!scratch[scratchUsed]) {
    layer.width = IMAGE_W;
    layer.height = IMAGE_H;
    scratch[scratchUsed] = layer;
  }
  scratchUsed += 1;
  const pen = layer.getContext("2d");
  if (!pen) return null;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = "source-over";
  pen.filter = "none";
  pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
  return pen;
}

function blitMasked(
  pen: CanvasRenderingContext2D,
  mask: HTMLCanvasElement,
  paint: (ink: CanvasRenderingContext2D) => void,
  blur = 0,
) {
  const ink = leaseLayer();
  if (!ink) return;
  if (blur > 0) ink.filter = `blur(${blur}px)`;
  paint(ink);
  ink.filter = "none";
  ink.globalAlpha = 1;
  ink.globalCompositeOperation = "destination-in";
  ink.drawImage(mask, 0, 0);
  ink.globalCompositeOperation = "source-over";
  pen.drawImage(ink.canvas, 0, 0);
}

function dropVisible(drop: ParisDrop, heavy: boolean) {
  if (heavy) return true;
  if (drop.layer === 2) return drop.gate < 0.34;
  if (drop.layer === 1) return drop.gate < 0.5;
  return drop.gate < 0.7;
}

function recycleDrop(drop: ParisDrop) {
  drop.box = pickView();
  const [x0, y0, x1] = PARIS_VIEWS[drop.box];
  drop.x = x0 + Math.random() * (x1 - x0);
  drop.y = y0 - Math.random() * 36;
}

function rainInk(time: TimeOfDay) {
  if (time === "day") return "36, 52, 68";
  if (time === "sunset") return "72, 50, 64";
  return "168, 188, 206";
}

function alphaCap(time: TimeOfDay) {
  if (time === "night") return 0.32;
  if (time === "sunset") return 0.46;
  return 0.5;
}

export function drawParisWeather(
  pen: CanvasRenderingContext2D,
  life: ParisLife,
  dt: number,
  rain: SkyWeather,
  clouds: SkyWeather,
  time: TimeOfDay,
  seconds: number,
) {
  scratchUsed = 0;
  const rainAmount = rain === "clear" ? 0 : rain === "heavy" ? 1 : 0.42;
  const cloudAmount = clouds === "clear" ? 0 : clouds === "heavy" ? 1 : 0.42;
  if (cloudAmount > 0) drawParisClouds(pen, life, dt, cloudAmount, time, seconds);
  if (rainAmount > 0) {
    drawParisRain(pen, life, dt, rainAmount, time, seconds);
    drawParisBeads(pen, life, dt, rainAmount, time);
  }
}

function drawParisClouds(
  pen: CanvasRenderingContext2D,
  life: ParisLife,
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
) {
  const heavy = amount > 0.7;
  const sprites = spritesFor(life, time);
  blitMasked(pen, life.masks.sky, (ink) => {
    const ordered = [...life.clouds].sort((a, b) => a.speed - b.speed);
    for (const cloud of ordered) {
      if (cloud.heavyOnly && !heavy) continue;
      const speed = cloud.speed * (heavy ? 1.12 : 0.78);
      cloud.x += speed * dt;
      const sprite = sprites[cloud.sprite % sprites.length];
      const scale = cloud.scale * (heavy ? 1.08 : 0.92);
      const width = sprite.width * scale;
      const height = sprite.height * scale;
      if (cloud.x > 1040) cloud.x = -width - 30;
      const y = cloud.y + Math.sin(seconds * 0.12 + cloud.bob) * 2.2;
      const alpha = cloud.alpha * (heavy ? 1.18 : 0.78) * (time === "night" ? 0.95 : 1);
      ink.globalAlpha = Math.min(time === "night" ? 0.86 : 0.7, alpha);
      ink.drawImage(sprite, cloud.x, y, width, height);
    }
    ink.globalAlpha = 1;
  }, 0.4);
}

function drawParisRain(
  pen: CanvasRenderingContext2D,
  life: ParisLife,
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
) {
  const heavy = amount > 0.7;
  const gust = Math.sin(seconds * 0.21) * (heavy ? 0.04 : 0.014);
  const rgb = rainInk(time);
  const cap = alphaCap(time);
  blitMasked(pen, life.masks.outdoor, (ink) => {
    ink.lineCap = "round";
    ink.lineJoin = "round";
    for (const drop of life.drops) {
      if (!dropVisible(drop, heavy)) continue;
      const speed = drop.speed * (heavy ? 1.4 : 0.78);
      const lean = drop.lean * (heavy ? 1.35 : 0.88) + gust;
      drop.y += speed * dt;
      drop.x += speed * dt * lean;
      const [left, , right, floor] = PARIS_VIEWS[drop.box];
      if (drop.y > floor + 8 || drop.x < left - 28 || drop.x > right + 28) recycleDrop(drop);
      const len = drop.length * (heavy ? 1.28 : 0.84);
      const depth = drop.layer === 0 ? 0.55 : drop.layer === 2 ? 1 : 0.78;
      const alpha = Math.min(cap, drop.alpha * depth * (heavy ? 1.12 : 0.92));
      const x1 = drop.x;
      const y1 = drop.y;
      const x0 = x1 - lean * len;
      const y0 = y1 - len;
      const shade = ink.createLinearGradient(x0, y0, x1, y1);
      shade.addColorStop(0, `rgba(${rgb}, 0)`);
      shade.addColorStop(0.16, `rgba(${rgb}, ${(alpha * 0.5).toFixed(3)})`);
      shade.addColorStop(0.48, `rgba(${rgb}, ${alpha.toFixed(3)})`);
      shade.addColorStop(0.84, `rgba(${rgb}, ${(alpha * 0.72).toFixed(3)})`);
      shade.addColorStop(1, `rgba(${rgb}, ${(alpha * 0.16).toFixed(3)})`);
      ink.strokeStyle = shade;
      ink.lineWidth = drop.width * (heavy ? 1.12 : 0.92);
      ink.beginPath();
      ink.moveTo(x0, y0);
      ink.quadraticCurveTo((x0 + x1) / 2 + drop.bow, (y0 + y1) / 2, x1, y1);
      ink.stroke();
      if (drop.layer === 2) {
        ink.fillStyle = `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`;
        ink.beginPath();
        ink.arc(x1, y1, drop.width * 0.42, 0, Math.PI * 2);
        ink.fill();
      }
    }
  }, heavy ? 0.2 : 0.35);
}

function drawParisBeads(pen: CanvasRenderingContext2D, life: ParisLife, dt: number, amount: number, time: TimeOfDay) {
  const heavy = amount > 0.7;
  blitMasked(pen, life.masks.glass, (ink) => {
    for (const bead of life.beads) {
      if (!heavy && bead.gate > 0.55) continue;
      bead.y += bead.speed * dt * (heavy ? 1.3 : 0.72);
      bead.x += Math.sin(bead.y * 0.045 + bead.sway) * 7 * dt;
      const box = PARIS_GLASS.find((item) => bead.x >= item[0] - 10 && bead.x <= item[2] + 10) ?? PARIS_GLASS[0];
      if (bead.y > box[3] || bead.x < box[0] - 8 || bead.x > box[2] + 8) {
        bead.y = box[1] + Math.random() * 10;
        bead.x = box[0] + Math.random() * (box[2] - box[0]);
      }
      const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(bead.x)));
      const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(bead.y)));
      if (!life.masks.glassHits[iy * IMAGE_W + ix]) continue;
      const lean = Math.sin(bead.sway + bead.y * 0.02) * bead.size * 0.18;
      drawGlassDrop(ink, bead.x, bead.y, bead.size * (heavy ? 0.95 : 0.78), bead.size * 2.6, time === "day" ? 0.62 : 0.5, lean);
    }
  });
}
