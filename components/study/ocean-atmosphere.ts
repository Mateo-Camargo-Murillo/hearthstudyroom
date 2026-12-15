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

/** Center mullion between the two main panes. */
const MAIN_MULLION: readonly [number, number, number, number] = [668, 40, 698, 460];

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

function inMullion(x: number, y: number) {
  return x >= MAIN_MULLION[0] && x <= MAIN_MULLION[2] && y >= MAIN_MULLION[1] && y <= MAIN_MULLION[3];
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

/** Clip rain/gulls to the two window openings the way Garden clips its doorway. */
export function clipOceanGlass(pen: CanvasRenderingContext2D) {
  pen.beginPath();
  pen.moveTo(MAIN_GLASS[0][0], MAIN_GLASS[0][1]);
  for (let i = 1; i < MAIN_GLASS.length; i += 1) pen.lineTo(MAIN_GLASS[i][0], MAIN_GLASS[i][1]);
  pen.closePath();
  pen.rect(SIDE_GLASS[0], SIDE_GLASS[1], SIDE_GLASS[2] - SIDE_GLASS[0], SIDE_GLASS[3] - SIDE_GLASS[1]);
  pen.clip();
}

/**
 * Masks come from the day plate so openings stay stable across Day/Sunset/Night.
 * Outdoor region is geometric glass minus plant / curtain / sill / mullion only.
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
      const isPlant = green > red + 4 && green >= blue && green > 42 && red < 185;
      // Curtains sit on the main casement edges — never treat the side pane sky as curtain.
      const inSidePane = x >= SIDE_GLASS[0] && x <= SIDE_GLASS[2];
      const isCurtain =
        !inSidePane &&
        (x < 705 || x > 1150) &&
        lum > 175 &&
        Math.abs(red - green) < 20 &&
        Math.abs(green - blue) < 26;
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
  const bush = dilate(plant, 3);
  for (let index = 0; index < bush.length; index += 1) {
    if (!bush[index]) continue;
    if (outdoor[index]) outdoorArea -= 1;
    outdoor[index] = 0;
    skyHits[index] = 0;
  }
  const sky = erode(skyHits);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!sky[y * IMAGE_W + x]) continue;
      const side = x >= SIDE_GLASS[0] + 8 && x <= SIDE_GLASS[2] - 8 && y >= SIDE_GLASS[1] + 24 && y <= 230;
      const main = x >= 760 && x <= 1120 && y >= 70 && y <= 220;
      if (!side && !main) sky[y * IMAGE_W + x] = 0;
    }
  }
  return {
    outdoor: maskCanvas(outdoor),
    outdoorHits: outdoor,
    skyHits: sky,
    outdoorArea: Math.max(1, outdoorArea),
    outdoorPoints: collectPoints(outdoor, 3),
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
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const point = pickPoint(masks.outdoorPoints);
        drop.x = point.x + (Math.random() - 0.5) * 4;
        // Narrow side pane loses streaks to horizontal lean quickly — re-seed
        // some drops mid-pane so density stays even across the full glass height.
        const midPane = Math.random() < 0.38;
        drop.y = midPane ? point.y : oceanLip(drop.x) - Math.random() * 40;
        const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(drop.x)));
        const checkY = midPane ? drop.y : Math.max(0, oceanLip(drop.x));
        const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(checkY)));
        if (masks.outdoorHits[iy * IMAGE_W + ix] || attempt > 16) return;
      }
    },
    outOfBounds: (drop) => {
      if (drop.x < SIDE_GLASS[0] - 24 || drop.x > 1205) return true;
      if (drop.y > oceanFloor(drop.x)) return true;
      // Narrow side pane: recycle as soon as a streak leaves outdoor glass so density stays even.
      const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(drop.x)));
      const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(drop.y)));
      if (drop.y > oceanLip(drop.x) + 8 && !masks.outdoorHits[iy * IMAGE_W + ix]) return true;
      return false;
    },
  };
}

export function createOceanLife(masks: OceanMasks): OceanLife {
  const placement = makeOceanPlacement(masks);
  const seedPlacement: RainPlacement = {
    place: (drop) => {
      // Seed throughout the outdoor volume so the first frame has no empty panes.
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
    nextGullAt: 0.55 + Math.random() * 0.85,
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

function skyAt(life: OceanLife, x: number, y: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(y)));
  return life.masks.skyHits[iy * IMAGE_W + ix] === 1;
}

function spawnGull(life: OceanLife): Gull {
  const fromLeft = Math.random() < 0.55;
  const size = 28 + Math.random() * 10;
  const speed = (34 + Math.random() * 22) * (fromLeft ? 1 : -1);
  for (let attempt = 0; attempt < 48; attempt += 1) {
    // Enter from the open sky edges so birds cross the panes, not spawn mid-frame only.
    const trialX = fromLeft ? 770 + Math.random() * 40 : 1080 + Math.random() * 40;
    const trialY = 95 + Math.random() * 100;
    if (!skyAt(life, trialX, trialY)) continue;
    return {
      x: trialX,
      y: trialY,
      vx: speed,
      size,
      flap: Math.random() * Math.PI * 2,
      flapRate: 8 + Math.random() * 4,
      glide: Math.random() < 0.3 ? 1 : 0,
      glideFor: 1.1 + Math.random() * 2.2,
      flapFor: 0.9 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      bob: 0.4 + Math.random() * 0.5,
      life: 10 + Math.random() * 6,
      age: 0,
    };
  }
  const point = pickPoint(life.masks.skyPoints);
  return {
    x: point.x || 900,
    y: point.y || 120,
    vx: speed,
    size,
    flap: Math.random() * Math.PI * 2,
    flapRate: 8,
    glide: 0,
    glideFor: 1,
    flapFor: 1,
    phase: Math.random() * Math.PI * 2,
    bob: 0.45,
    life: 10,
    age: 0,
  };
}

function maybeSpawnGulls(life: OceanLife, dt: number) {
  life.enteredAt += dt;
  life.nextGullAt -= dt;
  if (life.gulls.length > 0 || life.nextGullAt > 0) return;
  const firstFlock = life.enteredAt < 5;
  const count = firstFlock ? 3 : Math.random() < 0.45 ? 2 : 3;
  for (let i = 0; i < count; i += 1) {
    const gull = spawnGull(life);
    // Spread across the sky band so several birds read at once.
    gull.x += (i - (count - 1) / 2) * (48 + Math.random() * 22);
    gull.y += (i - 1) * (10 + Math.random() * 8) + (Math.random() - 0.5) * 8;
    gull.age = firstFlock ? -i * 0.12 : -i * (0.15 + Math.random() * 0.25);
    life.gulls.push(gull);
  }
  // First flock within ~3s; later flocks every ~15–25s.
  life.nextGullAt = 15 + Math.random() * 10;
}

function outdoorAt(life: OceanLife, x: number, y: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(y)));
  return life.masks.outdoorHits[iy * IMAGE_W + ix] === 1;
}

function drawGullBody(pen: CanvasRenderingContext2D, gull: Gull) {
  const flapping = gull.glide < 0.5;
  const wing = flapping ? Math.sin(gull.flap) * 0.95 : -0.1 + Math.sin(gull.phase) * 0.05;
  const dir = gull.vx >= 0 ? 1 : -1;
  const s = gull.size;
  const fill = "rgba(18, 22, 30, 0.98)";

  pen.save();
  pen.translate(gull.x, gull.y);
  pen.scale(dir, 1);
  pen.fillStyle = fill;
  pen.strokeStyle = fill;
  pen.lineCap = "round";
  pen.lineJoin = "round";

  pen.beginPath();
  pen.moveTo(-s * 0.06, s * 0.02);
  pen.quadraticCurveTo(-s * 0.34, -s * (0.62 + wing * 0.6), -s * 1.12, -s * (0.1 + Math.max(0, wing) * 0.4));
  pen.quadraticCurveTo(-s * 0.52, -s * (0.02 + wing * 0.22), -s * 0.1, s * 0.1);
  pen.closePath();
  pen.fill();

  pen.beginPath();
  pen.moveTo(s * 0.05, s * 0.02);
  pen.quadraticCurveTo(s * 0.34, -s * (0.58 + wing * 0.55), s * 1.1, -s * (0.08 + Math.max(0, wing) * 0.35));
  pen.quadraticCurveTo(s * 0.5, -s * (0.01 + wing * 0.2), s * 0.12, s * 0.1);
  pen.closePath();
  pen.fill();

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

function drawOceanGulls(pen: CanvasRenderingContext2D, life: OceanLife, dt: number) {
  maybeSpawnGulls(life, dt);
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
    // Stay in outdoor glass; do not cull on the narrow sky band mid-flight.
    if (offscreen || gull.age > gull.life || !outdoorAt(life, gull.x, gull.y)) {
      life.gulls.splice(index, 1);
      continue;
    }
    drawGullBody(ink, gull);
  }
  // Keep birds outside the room: behind frames / curtains / plant.
  ink.globalCompositeOperation = "destination-in";
  ink.drawImage(life.masks.outdoor, 0, 0);
  ink.globalCompositeOperation = "source-over";
  pen.drawImage(ink.canvas, 0, 0);
}

/**
 * Ocean weather uses the shared Japanese Garden rain (`drawGardenStyleRain`)
 * with no overlays or lighting changes — only clipping / particle count differ.
 */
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
    if (life.nextGullAt < 2.5) life.nextGullAt = 2.5 + Math.random() * 1.2;
    // Same drawGardenStyleRain call Garden uses; mask only clips to outdoor glass.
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
  drawOceanGulls(pen, life, dt);
}
