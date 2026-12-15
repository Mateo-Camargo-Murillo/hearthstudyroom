import type { SkyWeather, TimeOfDay } from "@/lib/atmosphere";

const IMAGE_W = 1280;
const IMAGE_H = 720;

/** Main casement through the curtains, in 1280×720 plate space. */
const MAIN_GLASS: ReadonlyArray<readonly [number, number]> = [
  [690, 46],
  [860, 28],
  [1040, 14],
  [1168, 10],
  [1182, 96],
  [1188, 230],
  [1174, 370],
  [1150, 478],
  [1000, 496],
  [840, 480],
  [720, 458],
  [692, 420],
  [686, 170],
];

/** Narrow side pane left of the curtain post. */
const SIDE_GLASS: readonly [number, number, number, number] = [554, 52, 626, 408];

type Box = readonly [number, number, number, number];

type OceanDrop = {
  box: number;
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

type Gull = {
  x: number;
  y: number;
  vx: number;
  size: number;
  flap: number;
  flapRate: number;
  glide: number;
  glideFor: number;
  flapFor: number;
  phase: number;
  bob: number;
  life: number;
  age: number;
  tint: number;
};

export type OceanMasks = {
  outdoor: HTMLCanvasElement;
  skyHits: Uint8Array;
};

export type OceanLife = {
  masks: OceanMasks;
  drops: OceanDrop[];
  gulls: Gull[];
  nextGullAt: number;
};

const VIEWS: readonly Box[] = [
  SIDE_GLASS,
  [690, 14, 900, 470],
  [900, 10, 1050, 490],
  [1050, 8, 1188, 490],
];

const VIEW_WEIGHTS = VIEWS.map(([x0, y0, x1, y1]) => Math.max(1, (x1 - x0) * (y1 - y0)));
const VIEW_WEIGHT_TOTAL = VIEW_WEIGHTS.reduce((sum, weight) => sum + weight, 0);

function inGlass(x: number, y: number) {
  if (x >= SIDE_GLASS[0] && x <= SIDE_GLASS[2] && y >= SIDE_GLASS[1] && y <= SIDE_GLASS[3]) return true;
  let hit = false;
  for (let i = 0, j = MAIN_GLASS.length - 1; i < MAIN_GLASS.length; j = i, i += 1) {
    const [xi, yi] = MAIN_GLASS[i];
    const [xj, yj] = MAIN_GLASS[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0001) + xi) hit = !hit;
  }
  return hit;
}

function horizonAt(x: number) {
  if (x < 1000) return 287;
  return 287 - Math.min(1, (x - 1000) / 180) * 16;
}

/** Curtains, foliage, posts, and sill stay out of the weather mask. */
function blocked(red: number, green: number, blue: number, x: number, y: number) {
  if (green > red + 4 && green >= blue && green > 42 && red < 185) return true;
  if (blue < 108 && red > blue + 24 && red > 55 && green > 35 && green < 190) return true;
  if (x < 660 && y > 300 && blue + 14 < Math.max(red, green) && blue < 190 && red > 90) return true;
  if (y > 470 && red > 70 && green > 50 && blue < 140) return true;
  return false;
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

function dilate(mask: Uint8Array, radius: number) {
  const out = new Uint8Array(mask);
  const r2 = radius * radius;
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!mask[y * IMAGE_W + x]) continue;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(IMAGE_H - 1, y + radius);
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(IMAGE_W - 1, x + radius);
      for (let yy = y0; yy <= y1; yy += 1) {
        for (let xx = x0; xx <= x1; xx += 1) {
          const dx = xx - x;
          const dy = yy - y;
          if (dx * dx + dy * dy <= r2) out[yy * IMAGE_W + xx] = 1;
        }
      }
    }
  }
  return out;
}

function maskCanvas(alpha: Uint8Array) {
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
  return canvas;
}

/**
 * Masks come from the day plate so rain openings stay stable across Day/Sunset/Night.
 */
export async function buildOceanMasks(plateSrc = "/rooms/ocean-view-day.jpg"): Promise<OceanMasks | null> {
  const image = new Image();
  image.src = plateSrc;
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
  const solid = new Uint8Array(IMAGE_W * IMAGE_H);
  const skyHits = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!inGlass(x, y)) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (blocked(red, green, blue, x, y)) {
        solid[y * IMAGE_W + x] = 1;
        continue;
      }
      outdoor[y * IMAGE_W + x] = 1;
      if (y < horizonAt(x) - 2) skyHits[y * IMAGE_W + x] = 1;
    }
  }
  const held = dilate(solid, 5);
  for (let index = 0; index < held.length; index += 1) {
    if (!held[index]) continue;
    outdoor[index] = 0;
    skyHits[index] = 0;
  }
  return {
    outdoor: maskCanvas(erode(erode(outdoor))),
    skyHits: erode(skyHits),
  };
}

function pickView() {
  let roll = Math.random() * VIEW_WEIGHT_TOTAL;
  for (let index = 0; index < VIEWS.length; index += 1) {
    roll -= VIEW_WEIGHTS[index];
    if (roll <= 0) return index;
  }
  return VIEWS.length - 1;
}

/**
 * Same density / size / speed ranges as Japanese Garden rain
 * (seedGardenRain), placed inside the ocean window openings.
 */
function seedDrops(): OceanDrop[] {
  const drops: OceanDrop[] = [];
  const add = (count: number, layer: 0 | 1 | 2) => {
    for (let i = 0; i < count; i += 1) {
      const far = layer === 0;
      const near = layer === 2;
      const wind = far ? 0.11 : near ? 0.22 : 0.16;
      const box = pickView();
      const [x0, y0, x1, y1] = VIEWS[box];
      drops.push({
        box,
        x: x0 + Math.random() * (x1 - x0),
        y: y0 + Math.random() * Math.max(12, y1 - y0),
        speed: far ? 150 + Math.random() * 80 : near ? 320 + Math.random() * 130 : 210 + Math.random() * 90,
        length: far ? 18 + Math.random() * 14 : near ? 40 + Math.random() * 22 : 26 + Math.random() * 16,
        width: far ? 0.38 + Math.random() * 0.14 : near ? 0.62 + Math.random() * 0.22 : 0.46 + Math.random() * 0.16,
        alpha: far ? 0.14 + Math.random() * 0.08 : near ? 0.24 + Math.random() * 0.1 : 0.18 + Math.random() * 0.08,
        lean: wind + (Math.random() - 0.5) * 0.05,
        gate: Math.random(),
        layer,
      });
    }
  };
  add(520, 0);
  add(220, 1);
  add(72, 2);
  return drops;
}

export function createOceanLife(masks: OceanMasks): OceanLife {
  return {
    masks,
    drops: seedDrops(),
    gulls: [],
    nextGullAt: 1.2 + Math.random() * 2.4,
  };
}

const scratch: HTMLCanvasElement[] = [];
let scratchUsed = 0;

function leaseLayer() {
  const layer = scratch[scratchUsed] ?? document.createElement("canvas");
  if (!scratch[scratchUsed]) scratch[scratchUsed] = layer;
  if (layer.width !== IMAGE_W || layer.height !== IMAGE_H) {
    layer.width = IMAGE_W;
    layer.height = IMAGE_H;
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

/** Same light-rain gates as gardenDropVisible. */
function dropVisible(drop: OceanDrop, heavy: boolean) {
  if (heavy) return true;
  if (drop.layer === 2) return drop.gate < 0.22;
  if (drop.layer === 1) return drop.gate < 0.46;
  return drop.gate < 0.52;
}

function recycleDrop(drop: OceanDrop) {
  drop.box = pickView();
  const [x0, y0, x1] = VIEWS[drop.box];
  drop.x = x0 + Math.random() * (x1 - x0);
  drop.y = y0 - Math.random() * 40;
}

/** Same ink as gardenRainInk. */
function rainInk(time: TimeOfDay) {
  if (time === "day") return "36, 52, 68";
  if (time === "sunset") return "72, 54, 64";
  return "170, 188, 208";
}

let oceanRainLayer: HTMLCanvasElement | null = null;
let oceanRainSoft: HTMLCanvasElement | null = null;

function rainScratch() {
  if (!oceanRainLayer) {
    oceanRainLayer = document.createElement("canvas");
    oceanRainLayer.width = IMAGE_W;
    oceanRainLayer.height = IMAGE_H;
  }
  const ink = oceanRainLayer.getContext("2d");
  if (!ink) return null;
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.globalAlpha = 1;
  ink.globalCompositeOperation = "source-over";
  ink.filter = "none";
  ink.clearRect(0, 0, IMAGE_W, IMAGE_H);
  return ink;
}

function rainSoftScratch() {
  if (!oceanRainSoft) {
    oceanRainSoft = document.createElement("canvas");
    oceanRainSoft.width = IMAGE_W;
    oceanRainSoft.height = IMAGE_H;
  }
  const ink = oceanRainSoft.getContext("2d");
  if (!ink) return null;
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.globalAlpha = 1;
  ink.globalCompositeOperation = "source-over";
  ink.filter = "none";
  ink.clearRect(0, 0, IMAGE_W, IMAGE_H);
  return ink;
}

function drawOceanRain(
  pen: CanvasRenderingContext2D,
  life: OceanLife,
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
) {
  const heavy = amount > 0.7;
  const gust = Math.sin(seconds * 0.17) * (heavy ? 0.03 : 0.012);
  const ink = rainScratch();
  if (!ink) return;
  ink.lineCap = "round";
  const rgb = rainInk(time);
  for (const drop of life.drops) {
    if (!dropVisible(drop, heavy)) continue;
    const speed = drop.speed * (heavy ? 1.4 : 0.84);
    const lean = drop.lean * (heavy ? 1.4 : 1) + gust;
    drop.y += speed * dt;
    drop.x += speed * dt * lean;
    const [left, , right, floor] = VIEWS[drop.box];
    if (drop.x < left + 1) drop.x = left + 1;
    if (drop.x > right - 1) drop.x = right - 1;
    if (drop.y > floor) recycleDrop(drop);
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
  const soft = rainSoftScratch();
  if (!soft) return;
  soft.filter = heavy ? "blur(0.6px)" : "blur(0.75px)";
  soft.drawImage(ink.canvas, 0, 0);
  soft.filter = "none";
  soft.globalCompositeOperation = "destination-in";
  soft.drawImage(life.masks.outdoor, 0, 0);
  soft.globalCompositeOperation = "source-over";
  pen.drawImage(soft.canvas, 0, 0);
}

function skyAt(life: OceanLife, x: number, y: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(y)));
  return life.masks.skyHits[iy * IMAGE_W + ix] === 1;
}

function skyClear(life: OceanLife, x: number, y: number, radius: number) {
  for (let i = 0; i < 8; i += 1) {
    const ang = (Math.PI * 2 * i) / 8;
    if (!skyAt(life, x + Math.cos(ang) * radius, y + Math.sin(ang) * radius * 0.55)) return false;
  }
  return skyAt(life, x, y);
}

function spawnGull(life: OceanLife, time: TimeOfDay): Gull | null {
  const fromLeft = Math.random() < 0.55;
  const size = 14 + Math.random() * 10;
  const speed = (20 + Math.random() * 24) * (fromLeft ? 1 : -1);
  let x = 0;
  let y = 0;
  let found = false;
  for (let attempt = 0; attempt < 48; attempt += 1) {
    // Keep birds in the open mid-sky of the main casement, away from the coast edge.
    const trialX = 760 + Math.random() * 280;
    const trialY = 78 + Math.random() * 130;
    if (!skyClear(life, trialX, trialY, size)) continue;
    x = trialX;
    y = trialY;
    found = true;
    break;
  }
  if (!found) return null;
  const glideFor = 1.4 + Math.random() * 2.8;
  return {
    x,
    y,
    vx: speed,
    size,
    flap: Math.random() * Math.PI * 2,
    flapRate: 7.5 + Math.random() * 4.5,
    glide: Math.random() < 0.55 ? 1 : 0,
    glideFor,
    flapFor: 0.45 + Math.random() * 0.9,
    phase: Math.random() * Math.PI * 2,
    bob: 0.35 + Math.random() * 0.55,
    life: 8 + Math.random() * 7,
    age: 0,
    tint: time === "sunset" ? 0.72 + Math.random() * 0.18 : 0.55 + Math.random() * 0.25,
  };
}

function maybeSpawnGulls(life: OceanLife, dt: number, time: TimeOfDay, seconds: number) {
  life.nextGullAt -= dt;
  if (life.gulls.length >= 3 || life.nextGullAt > 0) return;
  const count = Math.random() < 0.7 ? 1 : Math.random() < 0.8 ? 2 : 3;
  let spawned = 0;
  for (let i = 0; i < count; i += 1) {
    const gull = spawnGull(life, time);
    if (!gull) continue;
    // Stagger companions so a pair does not share one silhouette.
    const offsetX = (i - (count - 1) / 2) * (18 + Math.random() * 16);
    const offsetY = (Math.random() - 0.5) * 18;
    if (!skyClear(life, gull.x + offsetX, gull.y + offsetY, gull.size * 0.8)) continue;
    gull.x += offsetX;
    gull.y += offsetY;
    gull.age = -i * (0.35 + Math.random() * 0.55);
    life.gulls.push(gull);
    spawned += 1;
  }
  life.nextGullAt = spawned > 0 ? 6 + Math.random() * 12 + Math.sin(seconds * 0.07) * 2 : 1.2 + Math.random() * 1.8;
}

function drawGullBody(pen: CanvasRenderingContext2D, gull: Gull, time: TimeOfDay) {
  const wing = gull.glide > 0.5
    ? -0.14 + Math.sin(gull.phase) * 0.05
    : Math.sin(gull.flap) * 0.7;
  const tip = gull.glide > 0.5 ? 0.18 : 0.12 + Math.abs(Math.sin(gull.flap)) * 0.36;
  const dir = gull.vx >= 0 ? 1 : -1;
  const s = gull.size;
  const alpha = time === "sunset" ? 0.62 + gull.tint * 0.26 : 0.58 + gull.tint * 0.28;
  const warm = time === "sunset";
  const fill = warm
    ? `rgba(${Math.round(44 + gull.tint * 22)}, ${Math.round(34 + gull.tint * 16)}, ${Math.round(32 + gull.tint * 14)}, ${alpha.toFixed(3)})`
    : `rgba(${Math.round(28 + gull.tint * 18)}, ${Math.round(32 + gull.tint * 16)}, ${Math.round(40 + gull.tint * 14)}, ${alpha.toFixed(3)})`;

  pen.save();
  pen.translate(gull.x, gull.y);
  pen.scale(dir, 1);
  pen.strokeStyle = fill;
  pen.fillStyle = fill;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.lineWidth = Math.max(1.6, s * 0.2);

  // Classic distant gull: two soft arcs meeting at the body.
  pen.beginPath();
  pen.moveTo(-s, -s * (0.04 + tip * 0.3));
  pen.quadraticCurveTo(-s * 0.4, -s * (0.48 + wing), 0, s * 0.04);
  pen.quadraticCurveTo(s * 0.4, -s * (0.46 + wing * 0.95), s, -s * (0.03 + tip * 0.28));
  pen.stroke();

  // A second, lighter pass gives the mark a little painted weight.
  pen.globalAlpha = 0.55;
  pen.lineWidth = Math.max(1.1, s * 0.12);
  pen.beginPath();
  pen.moveTo(-s * 0.88, -s * (0.02 + tip * 0.25));
  pen.quadraticCurveTo(-s * 0.36, -s * (0.4 + wing * 0.85), 0, s * 0.01);
  pen.quadraticCurveTo(s * 0.36, -s * (0.38 + wing * 0.8), s * 0.88, -s * (0.02 + tip * 0.22));
  pen.stroke();
  pen.globalAlpha = 1;

  pen.beginPath();
  pen.ellipse(0, s * 0.04, s * 0.16, s * 0.06, -0.08, 0, Math.PI * 2);
  pen.fill();

  pen.restore();
}

function drawOceanGulls(
  pen: CanvasRenderingContext2D,
  life: OceanLife,
  dt: number,
  time: TimeOfDay,
  seconds: number,
) {
  maybeSpawnGulls(life, dt, time, seconds);
  if (life.gulls.length === 0) return;
  const ink = leaseLayer();
  if (!ink) return;
  for (let index = life.gulls.length - 1; index >= 0; index -= 1) {
    const gull = life.gulls[index];
    gull.age += dt;
    if (gull.age < 0) continue;
    if (gull.glide > 0.5) {
      gull.glideFor -= dt;
      if (gull.glideFor <= 0) {
        gull.glide = 0;
        gull.flapFor = 0.5 + Math.random() * 1.1;
        gull.flapRate = 7 + Math.random() * 5;
      }
    } else {
      gull.flap += gull.flapRate * dt;
      gull.flapFor -= dt;
      if (gull.flapFor <= 0) {
        gull.glide = 1;
        gull.glideFor = 1.2 + Math.random() * 3.2;
      }
    }
    gull.x += gull.vx * dt;
    gull.y += Math.sin(seconds * 0.9 + gull.phase) * gull.bob * dt * 6;
    const offscreen = gull.vx > 0 ? gull.x > 1180 : gull.x < 640;
    const expired = gull.age > gull.life;
    if (offscreen || expired || !skyAt(life, gull.x, gull.y)) {
      life.gulls.splice(index, 1);
      continue;
    }
    drawGullBody(ink, gull, time);
  }
  // Soften slightly so the marks feel painted, then keep them outside the glass only.
  const soft = leaseLayer();
  if (soft) {
    soft.filter = "blur(0.4px)";
    soft.drawImage(ink.canvas, 0, 0);
    soft.filter = "none";
    soft.globalCompositeOperation = "destination-in";
    soft.drawImage(life.masks.outdoor, 0, 0);
    soft.globalCompositeOperation = "source-over";
    pen.drawImage(soft.canvas, 0, 0);
  } else {
    ink.globalCompositeOperation = "destination-in";
    ink.drawImage(life.masks.outdoor, 0, 0);
    ink.globalCompositeOperation = "source-over";
    pen.drawImage(ink.canvas, 0, 0);
  }
}

export function drawOceanWeather(
  pen: CanvasRenderingContext2D,
  life: OceanLife,
  dt: number,
  rain: SkyWeather,
  time: TimeOfDay,
  seconds: number,
) {
  scratchUsed = 0;
  const rainAmount = rain === "clear" ? 0 : rain === "heavy" ? 1 : 0.42;
  if (rainAmount > 0) {
    life.gulls.length = 0;
    life.nextGullAt = 4 + Math.random() * 6;
    drawOceanRain(pen, life, dt, rainAmount, time, seconds);
    return;
  }
  if (time === "night") {
    life.gulls.length = 0;
    life.nextGullAt = 3 + Math.random() * 5;
    return;
  }
  drawOceanGulls(pen, life, dt, time, seconds);
}
