import {
  drawGardenStyleRain,
  seedGardenStyleRain,
  type GardenStyleDrop,
  type RainPlacement,
} from "@/components/study/garden-style-rain";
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
  outdoorHits: Uint8Array;
  skyHits: Uint8Array;
  outdoorArea: number;
  outdoorPoints: Int32Array;
  skyPoints: Int32Array;
};

export type OceanLife = {
  masks: OceanMasks;
  drops: GardenStyleDrop[];
  placement: RainPlacement;
  gulls: Gull[];
  nextGullAt: number;
  enteredAt: number;
};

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

function collectPoints(mask: Uint8Array, stride = 2) {
  const points: number[] = [];
  for (let y = 0; y < IMAGE_H; y += stride) {
    for (let x = 0; x < IMAGE_W; x += stride) {
      if (!mask[y * IMAGE_W + x]) continue;
      points.push(x, y);
    }
  }
  return Int32Array.from(points);
}

function pickPoint(points: Int32Array) {
  if (points.length < 2) return { x: 900, y: 140 };
  const index = Math.floor(Math.random() * (points.length / 2)) * 2;
  return { x: points[index], y: points[index + 1] };
}

/** Center mullion between the two main panes, in plate pixels. */
const MAIN_MULLION: readonly [number, number, number, number] = [668, 40, 698, 460];

function inMullion(x: number, y: number) {
  return x >= MAIN_MULLION[0] && x <= MAIN_MULLION[2] && y >= MAIN_MULLION[1] && y <= MAIN_MULLION[3];
}

/**
 * Masks come from the day plate so rain openings stay stable across Day/Sunset/Night.
 * Outdoor openings are geometric (glass polys) so bright clouds cannot punch holes in the rain.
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
  const plant = new Uint8Array(IMAGE_W * IMAGE_H);
  const skyHits = new Uint8Array(IMAGE_W * IMAGE_H);
  let outdoorArea = 0;
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!inGlass(x, y) || inMullion(x, y)) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      // Only carve out plant / curtain / sill — never sky or clouds by color.
      const isPlant = green > red + 4 && green >= blue && green > 42 && red < 185;
      const isCurtain = (x < 705 || x > 1150) && lum > 175 && Math.abs(red - green) < 20 && Math.abs(green - blue) < 26;
      const isSill = y > 475 && red > 70 && green > 50 && blue < 140;
      if (isPlant) {
        plant[y * IMAGE_W + x] = 1;
        continue;
      }
      if (isCurtain || isSill) continue;
      outdoor[y * IMAGE_W + x] = 1;
      outdoorArea += 1;
      if (y < horizonAt(x) - 4) skyHits[y * IMAGE_W + x] = 1;
    }
  }
  const bush = dilate(plant, 4);
  for (let index = 0; index < bush.length; index += 1) {
    if (!bush[index]) continue;
    if (outdoor[index]) outdoorArea -= 1;
    outdoor[index] = 0;
    skyHits[index] = 0;
  }
  // No full-field erode: geometric openings already sit inside the glass, and
  // eroding left a bright halo against frames. Only the plant was inset above.
  const outdoorHits = outdoor;
  const sky = erode(skyHits);
  // Keep only mid-window sky for bird paths (both panes, away from frame edges).
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!sky[y * IMAGE_W + x]) continue;
      const side = x >= SIDE_GLASS[0] + 8 && x <= SIDE_GLASS[2] - 8 && y >= SIDE_GLASS[1] + 24 && y <= 230;
      const main = x >= 740 && x <= 1120 && y >= 70 && y <= 220;
      if (!side && !main) sky[y * IMAGE_W + x] = 0;
    }
  }
  return {
    outdoor: maskCanvas(outdoorHits),
    outdoorHits,
    skyHits: sky,
    outdoorArea: Math.max(1, outdoorArea),
    outdoorPoints: collectPoints(outdoorHits, 3),
    skyPoints: collectPoints(sky, 2),
  };
}

function oceanFloor(x: number) {
  if (x >= SIDE_GLASS[0] && x <= SIDE_GLASS[2]) return SIDE_GLASS[3] - 4;
  if (x < 720) return 420;
  if (x < 900) return 455;
  if (x < 1050) return 475;
  return 485;
}

function oceanLip(x: number) {
  if (x >= SIDE_GLASS[0] && x <= SIDE_GLASS[2]) return SIDE_GLASS[1] + 4;
  if (x < 860) return 40;
  if (x < 1040) return 22;
  return 12;
}

function makeOceanPlacement(masks: OceanMasks): RainPlacement {
  return {
    place: (drop) => {
      // Uniform outdoor samples — no column banding.
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const point = pickPoint(masks.outdoorPoints);
        const x = point.x + (Math.random() - 0.5) * 4;
        const lip = oceanLip(x);
        drop.x = x;
        drop.y = lip - Math.random() * 40;
        const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(drop.x)));
        const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(Math.max(0, lip))));
        if (masks.outdoorHits[iy * IMAGE_W + ix] || attempt > 16) return;
      }
    },
    outOfBounds: (drop) => {
      if (drop.x < SIDE_GLASS[0] - 24 || drop.x > 1205) return true;
      return drop.y > oceanFloor(drop.x);
    },
  };
}

export function createOceanLife(masks: OceanMasks): OceanLife {
  const placement = makeOceanPlacement(masks);
  const seedPlacement: RainPlacement = {
    place: (drop) => {
      // Seed into the outdoor volume evenly across both panes.
      for (let attempt = 0; attempt < 28; attempt += 1) {
        const point = pickPoint(masks.outdoorPoints);
        drop.x = point.x + (Math.random() - 0.5) * 6;
        drop.y = point.y + (Math.random() - 0.5) * 6;
        const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(drop.x)));
        const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(drop.y)));
        if (masks.outdoorHits[iy * IMAGE_W + ix]) return;
      }
      placement.place(drop);
    },
    outOfBounds: placement.outOfBounds,
  };
  return {
    masks,
    drops: seedGardenStyleRain(masks.outdoorArea, seedPlacement),
    placement,
    gulls: [],
    nextGullAt: 2.8 + Math.random() * 1.4,
    enteredAt: 0,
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

function drawOvercast(pen: CanvasRenderingContext2D, masks: OceanMasks, amount: number, time: TimeOfDay) {
  const veil = leaseLayer();
  if (!veil) return;
  const heavy = amount > 0.7;
  // Soft-edged cool veil so bright clouds dim without a hard rectangular stamp.
  if (time === "day") veil.fillStyle = heavy ? "rgba(52, 62, 78, 0.36)" : "rgba(52, 62, 78, 0.22)";
  else if (time === "sunset") veil.fillStyle = heavy ? "rgba(72, 58, 68, 0.34)" : "rgba(72, 58, 68, 0.22)";
  else veil.fillStyle = heavy ? "rgba(14, 24, 42, 0.28)" : "rgba(14, 24, 42, 0.16)";
  veil.fillRect(0, 0, IMAGE_W, IMAGE_H);
  veil.globalCompositeOperation = "destination-in";
  veil.filter = "blur(1.2px)";
  veil.drawImage(masks.outdoor, 0, 0);
  veil.filter = "none";
  veil.globalCompositeOperation = "source-over";
  pen.drawImage(veil.canvas, 0, 0);
}

function skyAt(life: OceanLife, x: number, y: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(y)));
  return life.masks.skyHits[iy * IMAGE_W + ix] === 1;
}

function skyClear(life: OceanLife, x: number, y: number, radius: number) {
  if (!skyAt(life, x, y)) return false;
  for (let i = 0; i < 6; i += 1) {
    const ang = (Math.PI * 2 * i) / 6;
    if (!skyAt(life, x + Math.cos(ang) * radius, y + Math.sin(ang) * radius * 0.45)) return false;
  }
  return true;
}

function spawnGull(life: OceanLife, time: TimeOfDay): Gull | null {
  if (life.masks.skyPoints.length < 4) return null;
  const fromLeft = Math.random() < 0.55;
  const size = 20 + Math.random() * 8;
  const speed = (24 + Math.random() * 20) * (fromLeft ? 1 : -1);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    // Prefer the open mid-sky of the main window so birds cross visible panes.
    const trialX = 780 + Math.random() * 260;
    const trialY = 90 + Math.random() * 100;
    if (!skyClear(life, trialX, trialY, size * 0.55)) continue;
    return {
      x: trialX,
      y: trialY,
      vx: speed,
      size,
      flap: Math.random() * Math.PI * 2,
      flapRate: 8 + Math.random() * 4,
      glide: Math.random() < 0.35 ? 1 : 0,
      glideFor: 1.1 + Math.random() * 2.2,
      flapFor: 0.8 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      bob: 0.4 + Math.random() * 0.5,
      life: 8 + Math.random() * 6,
      age: 0,
      tint: time === "sunset" ? 0.82 + Math.random() * 0.14 : 0.7 + Math.random() * 0.2,
    };
  }
  // Last resort: any sky sample so the flock still appears on time.
  const point = pickPoint(life.masks.skyPoints);
  return {
    x: point.x,
    y: point.y,
    vx: speed,
    size,
    flap: Math.random() * Math.PI * 2,
    flapRate: 8 + Math.random() * 4,
    glide: 0,
    glideFor: 1,
    flapFor: 1,
    phase: Math.random() * Math.PI * 2,
    bob: 0.45,
    life: 8,
    age: 0,
    tint: 0.75,
  };
}

function maybeSpawnGulls(life: OceanLife, dt: number, time: TimeOfDay) {
  life.enteredAt += dt;
  life.nextGullAt -= dt;
  if (life.gulls.length > 0 || life.nextGullAt > 0) return;
  const count = Math.random() < 0.45 ? 2 : 3;
  let spawned = 0;
  for (let i = 0; i < count; i += 1) {
    const gull = spawnGull(life, time);
    if (!gull) continue;
    gull.x += (i - (count - 1) / 2) * (26 + Math.random() * 16);
    gull.y += (Math.random() - 0.5) * 16;
    gull.age = -i * (0.2 + Math.random() * 0.3);
    life.gulls.push(gull);
    spawned += 1;
  }
  // First flock within ~3–5s; later flocks every ~10–20s.
  life.nextGullAt = spawned > 0 ? 10 + Math.random() * 10 : 0.6 + Math.random() * 0.6;
}

function drawGullBody(pen: CanvasRenderingContext2D, gull: Gull, time: TimeOfDay) {
  const flapping = gull.glide < 0.5;
  const wing = flapping ? Math.sin(gull.flap) * 0.95 : -0.1 + Math.sin(gull.phase) * 0.05;
  const dir = gull.vx >= 0 ? 1 : -1;
  const s = gull.size;
  const alpha = time === "sunset" ? 0.82 + gull.tint * 0.14 : 0.84 + gull.tint * 0.12;
  const fill = time === "sunset"
    ? `rgba(${Math.round(28 + gull.tint * 14)}, ${Math.round(22 + gull.tint * 10)}, ${Math.round(22 + gull.tint * 8)}, ${alpha.toFixed(3)})`
    : `rgba(${Math.round(16 + gull.tint * 10)}, ${Math.round(18 + gull.tint * 10)}, ${Math.round(24 + gull.tint * 10)}, ${alpha.toFixed(3)})`;

  pen.save();
  pen.translate(gull.x, gull.y);
  pen.scale(dir, 1);
  pen.fillStyle = fill;
  pen.strokeStyle = fill;
  pen.lineCap = "round";
  pen.lineJoin = "round";

  // Far wing (filled, articulated).
  pen.beginPath();
  pen.moveTo(-s * 0.06, s * 0.02);
  pen.quadraticCurveTo(-s * 0.34, -s * (0.62 + wing * 0.6), -s * 1.12, -s * (0.1 + Math.max(0, wing) * 0.4));
  pen.quadraticCurveTo(-s * 0.52, -s * (0.02 + wing * 0.22), -s * 0.1, s * 0.1);
  pen.closePath();
  pen.fill();

  // Near wing.
  pen.beginPath();
  pen.moveTo(s * 0.05, s * 0.02);
  pen.quadraticCurveTo(s * 0.34, -s * (0.58 + wing * 0.55), s * 1.1, -s * (0.08 + Math.max(0, wing) * 0.35));
  pen.quadraticCurveTo(s * 0.5, -s * (0.01 + wing * 0.2), s * 0.12, s * 0.1);
  pen.closePath();
  pen.fill();

  // Body, head, beak, and tail — a readable bird, not a V mark.
  pen.beginPath();
  pen.ellipse(0, s * 0.05, s * 0.32, s * 0.13, -0.16, 0, Math.PI * 2);
  pen.fill();
  pen.beginPath();
  pen.ellipse(s * 0.28, -s * 0.01, s * 0.13, s * 0.09, -0.18, 0, Math.PI * 2);
  pen.fill();
  pen.lineWidth = Math.max(1.2, s * 0.07);
  pen.beginPath();
  pen.moveTo(s * 0.38, 0);
  pen.lineTo(s * 0.55, s * 0.03);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(-s * 0.22, s * 0.05);
  pen.quadraticCurveTo(-s * 0.48, s * 0.14, -s * 0.62, s * 0.02);
  pen.quadraticCurveTo(-s * 0.4, s * 0.08, -s * 0.18, s * 0.06);
  pen.fill();

  pen.restore();
}

function drawOceanGulls(
  pen: CanvasRenderingContext2D,
  life: OceanLife,
  dt: number,
  time: TimeOfDay,
) {
  maybeSpawnGulls(life, dt, time);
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
        gull.flapFor = 0.6 + Math.random() * 1.2;
        gull.flapRate = 7.5 + Math.random() * 4.5;
      }
    } else {
      gull.flap += gull.flapRate * dt;
      gull.flapFor -= dt;
      if (gull.flapFor <= 0) {
        gull.glide = 1;
        gull.glideFor = 1 + Math.random() * 2.4;
      }
    }
    gull.x += gull.vx * dt;
    gull.y += Math.sin(life.enteredAt * 0.9 + gull.phase) * gull.bob * dt * 7;
    const offscreen = gull.vx > 0 ? gull.x > 1185 : gull.x < 620;
    if (offscreen || gull.age > gull.life || !skyAt(life, gull.x, gull.y)) {
      life.gulls.splice(index, 1);
      continue;
    }
    drawGullBody(ink, gull, time);
  }
  ink.globalCompositeOperation = "destination-in";
  ink.drawImage(life.masks.outdoor, 0, 0);
  ink.globalCompositeOperation = "source-over";
  pen.drawImage(ink.canvas, 0, 0);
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
    if (life.gulls.length > 0) life.gulls.length = 0;
    // Keep a pending first-flock timer; do not reset every rainy frame.
    if (life.nextGullAt < 2.5) life.nextGullAt = 3 + Math.random() * 1.5;
    drawOvercast(pen, life.masks, rainAmount, time);
    drawGardenStyleRain(pen, life.drops, life.placement, dt, rainAmount, time, seconds, {
      layerKey: "ocean-view",
      mask: life.masks.outdoor,
    });
    return;
  }
  if (time === "night") {
    if (life.gulls.length > 0) life.gulls.length = 0;
    return;
  }
  drawOceanGulls(pen, life, dt, time);
}
