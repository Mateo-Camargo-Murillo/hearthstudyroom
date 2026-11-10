import type { TimeOfDay } from "@/lib/atmosphere";

const IMAGE_W = 1280;
const IMAGE_H = 720;

export type CottageMask = {
  outdoor: HTMLCanvasElement;
  hits: Uint8Array;
  /** Top and bottom of the outdoor view for each column, or -1 when that column is frame. */
  ceil: Int16Array;
  floor: Int16Array;
  columns: number[];
};

type CottageDrop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  lean: number;
  layer: 0 | 1 | 2;
  gate: number;
};

export type CottageRain = {
  mask: CottageMask;
  drops: CottageDrop[];
};

let maskTask: Promise<CottageMask | null> | null = null;

export function loadCottageMask() {
  maskTask ??= buildCottageMask();
  return maskTask;
}

function woodPixel(red: number, green: number, blue: number) {
  const lum = (red + green + blue) / 3;
  return red > 78 && red > green + 14 && red > blue + 30 && blue < 95 && lum < 175;
}

function palePixel(red: number, green: number, blue: number) {
  const lum = (red + green + blue) / 3;
  return lum > 178 && blue > 140 && green > 145;
}

function framePixel(red: number, green: number, blue: number) {
  const lum = (red + green + blue) / 3;
  return red > 68 && red > green + 8 && red > blue + 18 && blue < 110 && lum < 190;
}

function barrierPixel(red: number, green: number, blue: number, x: number) {
  if (woodPixel(red, green, blue) || framePixel(red, green, blue)) return true;
  // Curtains sit at the sides. The bright sky in the middle of the glass is outdoors.
  return palePixel(red, green, blue) && (x < 690 || x > 905);
}

/** Day plate only: the frame does not move between times of day. */
async function buildCottageMask(): Promise<CottageMask | null> {
  const image = new Image();
  image.src = "/rooms/forest-cottage-day.jpg";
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
  const blocked = new Uint8Array(IMAGE_W * IMAGE_H);
  const candidate = new Uint8Array(IMAGE_W * IMAGE_H);
  const y0 = 132;
  const y1 = 500;
  const x0 = 600;
  const x1 = 955;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const index = y * IMAGE_W + x;
      if (barrierPixel(red, green, blue, x)) {
        blocked[index] = 1;
        continue;
      }
      const lum = (red + green + blue) / 3;
      const foliage = green + 12 >= red && green > 36 && blue < 180;
      const sky = lum > 160 && green > 120 && !palePixel(red, green, blue);
      if (foliage || sky) candidate[index] = 1;
    }
  }
  const barrier = dilateBarrier(blocked, 2);
  for (let index = 0; index < candidate.length; index += 1) {
    if (barrier[index]) candidate[index] = 0;
  }
  const seeds = [800, 220, 760, 300, 840, 340, 800, 420, 730, 200, 880, 240, 700, 450, 650, 420, 630, 450].flatMap((_, index, list) => (
    index % 2 === 0 ? [list[index + 1] * IMAGE_W + list[index]] : []
  ));
  const flooded = floodOutdoor(candidate, seeds);
  const filled = closeSmallHoles(flooded, 3);
  for (let index = 0; index < filled.length; index += 1) {
    if (barrier[index]) filled[index] = 0;
  }
  const opened = largestRegions(erodeMask(filled), 500);
  const hits = new Uint8Array(opened);
  for (let x = x0; x < x1; x += 1) {
    let sill = -1;
    for (let y = 455; y < 520; y += 1) {
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      const tanSill = red > green + 18 && red > blue + 20 && lum > 90;
      if (woodPixel(red, green, blue) || framePixel(red, green, blue) || tanSill) {
        sill = y;
        break;
      }
    }
    const cut = sill > 0 ? sill - 2 : 496;
    for (let y = cut; y < IMAGE_H; y += 1) hits[y * IMAGE_W + x] = 0;
  }
  const ceil = new Int16Array(IMAGE_W).fill(-1);
  const floor = new Int16Array(IMAGE_W).fill(-1);
  const columns: number[] = [];
  for (let x = 0; x < IMAGE_W; x += 1) {
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < IMAGE_H; y += 1) {
      if (!hits[y * IMAGE_W + x]) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    if (top < 0 || bottom - top < 24) continue;
    ceil[x] = top;
    floor[x] = bottom;
    columns.push(x);
  }
  const outdoor = document.createElement("canvas");
  outdoor.width = IMAGE_W;
  outdoor.height = IMAGE_H;
  const ink = outdoor.getContext("2d");
  if (!ink) return null;
  const imageData = ink.createImageData(IMAGE_W, IMAGE_H);
  for (let index = 0; index < hits.length; index += 1) {
    if (!hits[index]) continue;
    const offset = index * 4;
    imageData.data[offset] = 255;
    imageData.data[offset + 1] = 255;
    imageData.data[offset + 2] = 255;
    imageData.data[offset + 3] = 255;
  }
  ink.putImageData(imageData, 0, 0);
  return { outdoor, hits, ceil, floor, columns };
}

function dilateBarrier(source: Uint8Array, radius: number) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const reach = radius * radius;
  for (let y = 120; y < 520; y += 1) {
    for (let x = 580; x < 980; x += 1) {
      if (!source[y * IMAGE_W + x]) continue;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= IMAGE_H) continue;
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (dx * dx + dy * dy > reach) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= IMAGE_W) continue;
          out[yy * IMAGE_W + xx] = 1;
        }
      }
    }
  }
  return out;
}

function floodOutdoor(candidate: Uint8Array, seeds: number[]) {
  const out = new Uint8Array(candidate.length);
  const stack: number[] = [];
  for (const seed of seeds) {
    if (!candidate[seed] || out[seed]) continue;
    stack.push(seed);
    out[seed] = 1;
    while (stack.length) {
      const index = stack.pop() as number;
      const x = index % IMAGE_W;
      const next = [index - 1, index + 1, index - IMAGE_W, index + IMAGE_W];
      for (const neighbor of next) {
        if (neighbor < 0 || neighbor >= candidate.length || out[neighbor] || !candidate[neighbor]) continue;
        if (Math.abs((neighbor % IMAGE_W) - x) > 1) continue;
        out[neighbor] = 1;
        stack.push(neighbor);
      }
    }
  }
  return out;
}

function closeSmallHoles(source: Uint8Array, radius: number) {
  const grown = dilateBarrier(source, radius);
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const reach = radius * radius;
  for (let y = 120 + radius; y < 520 - radius; y += 1) {
    for (let x = 580 + radius; x < 980 - radius; x += 1) {
      if (!grown[y * IMAGE_W + x]) continue;
      let keep = true;
      for (let dy = -radius; dy <= radius && keep; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (dx * dx + dy * dy > reach) continue;
          if (!grown[(y + dy) * IMAGE_W + x + dx]) {
            keep = false;
            break;
          }
        }
      }
      if (keep) out[y * IMAGE_W + x] = 1;
    }
  }
  return out;
}

function erodeMask(source: Uint8Array) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = 121; y < 519; y += 1) {
    for (let x = 581; x < 979; x += 1) {
      const index = y * IMAGE_W + x;
      if (!source[index]) continue;
      if (source[index - 1] && source[index + 1] && source[index - IMAGE_W] && source[index + IMAGE_W]) out[index] = 1;
    }
  }
  return out;
}

function largestRegions(source: Uint8Array, minArea: number) {
  const seen = new Uint8Array(source.length);
  const out = new Uint8Array(source.length);
  const stack: number[] = [];
  for (let start = 0; start < source.length; start += 1) {
    if (!source[start] || seen[start]) continue;
    stack.push(start);
    seen[start] = 1;
    const members: number[] = [];
    while (stack.length) {
      const index = stack.pop() as number;
      members.push(index);
      const x = index % IMAGE_W;
      const y = (index - x) / IMAGE_W;
      const next = [index - 1, index + 1, index - IMAGE_W, index + IMAGE_W];
      for (const neighbor of next) {
        if (neighbor < 0 || neighbor >= source.length || seen[neighbor] || !source[neighbor]) continue;
        const nx = neighbor % IMAGE_W;
        if (Math.abs(nx - x) > 1) continue;
        if (y === 0 && neighbor === index - IMAGE_W) continue;
        seen[neighbor] = 1;
        stack.push(neighbor);
      }
    }
    if (members.length < minArea) continue;
    for (const index of members) out[index] = 1;
  }
  return out;
}

function spawn(mask: CottageMask, drop: CottageDrop) {
  const column = mask.columns[Math.floor(Math.random() * mask.columns.length)];
  const top = mask.ceil[column];
  const bottom = mask.floor[column];
  drop.x = column + (Math.random() - 0.5) * 2;
  drop.y = top - Math.random() * 40;
  if (bottom > top) drop.y = top + Math.random() * (bottom - top);
}

export function createCottageRain(mask: CottageMask): CottageRain {
  const drops: CottageDrop[] = [];
  const add = (count: number, layer: 0 | 1 | 2) => {
    for (let i = 0; i < count; i += 1) {
      const far = layer === 0;
      const near = layer === 2;
      const speed = far ? 100 + Math.random() * 70 : near ? 420 + Math.random() * 180 : 230 + Math.random() * 120;
      const drop: CottageDrop = {
        x: 0,
        y: 0,
        speed,
        length: far ? 6 + Math.random() * 14 : near ? 34 + Math.random() * 68 : 12 + Math.random() * 42,
        width: far ? 1.7 + Math.random() * 1.1 : near ? 1.05 + Math.random() * 0.7 : 1.25 + Math.random() * 0.85,
        lean: (Math.random() - 0.5) * (far ? 0.06 : near ? 0.28 : 0.16),
        layer,
        gate: Math.random(),
      };
      spawn(mask, drop);
      drops.push(drop);
    }
  };
  add(340, 0);
  add(170, 1);
  add(72, 2);
  return { mask, drops };
}

type StreakSprite = {
  canvas: HTMLCanvasElement;
};

type StreakSet = {
  far: StreakSprite;
  varied: StreakSprite[];
};

const streakSprites = new Map<TimeOfDay, StreakSet>();

function makeStreak(
  body: readonly [number, number, number],
  head: readonly [number, number, number],
  peak: number,
  tip: number,
  soft: boolean,
): StreakSprite {
  const width = soft ? 20 : 10;
  const height = 96;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ink = canvas.getContext("2d");
  if (!ink) return { canvas };
  const [red, green, blue] = body;
  const [headRed, headGreen, headBlue] = head;
  const fade = ink.createLinearGradient(0, 0, 0, height);
  fade.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0)`);
  fade.addColorStop(Math.max(0.04, peak - 0.34), `rgba(${red}, ${green}, ${blue}, ${soft ? 0.45 : 0.7})`);
  fade.addColorStop(peak, `rgba(${headRed}, ${headGreen}, ${headBlue}, ${soft ? 0.62 : 0.55 + tip * 0.45})`);
  fade.addColorStop(Math.min(0.98, peak + 0.08), `rgba(${headRed}, ${headGreen}, ${headBlue}, ${tip * (soft ? 0.2 : 0.5)})`);
  fade.addColorStop(1, `rgba(${headRed}, ${headGreen}, ${headBlue}, 0)`);
  ink.fillStyle = fade;
  ink.fillRect(0, 0, width, height);
  const round = ink.createLinearGradient(0, 0, width, 0);
  round.addColorStop(0, "rgba(0, 0, 0, 0)");
  round.addColorStop(soft ? 0.22 : 0.34, "rgba(0, 0, 0, 0.4)");
  round.addColorStop(0.5, "rgba(0, 0, 0, 1)");
  round.addColorStop(soft ? 0.78 : 0.66, "rgba(0, 0, 0, 0.4)");
  round.addColorStop(1, "rgba(0, 0, 0, 0)");
  ink.globalCompositeOperation = "destination-in";
  ink.fillStyle = round;
  ink.fillRect(0, 0, width, height);
  return { canvas };
}

function streaksFor(time: TimeOfDay): StreakSet {
  const cached = streakSprites.get(time);
  if (cached) return cached;
  const tone = time === "sunset"
    ? { body: [90, 40, 22] as const, head: [164, 86, 44] as const }
    : time === "night"
      ? { body: [142, 160, 174] as const, head: [186, 202, 212] as const }
      : { body: [16, 32, 28] as const, head: [40, 62, 52] as const };
  const made: StreakSet = {
    far: makeStreak(tone.body, tone.body, 0.58, 0, true),
    varied: [
      makeStreak(tone.body, tone.head, 0.9, 0.85, false),
      makeStreak(tone.body, tone.head, 0.72, 0.45, false),
      makeStreak(tone.body, tone.head, 0.84, 0.2, false),
    ],
  };
  streakSprites.set(time, made);
  return made;
}

function paintStreak(pen: CanvasRenderingContext2D, sprite: StreakSprite, x: number, y: number, lean: number, length: number, width: number, alpha: number) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(-Math.atan(lean));
  pen.globalAlpha = alpha;
  pen.drawImage(sprite.canvas, -width / 2, -length, width, length);
  pen.restore();
}

export function drawCottageRain(
  pen: CanvasRenderingContext2D,
  rain: CottageRain,
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
) {
  const heavy = amount > 0.7;
  const wind = 0.045 + Math.sin(seconds * 0.11) * (heavy ? 0.055 : 0.028) + Math.sin(seconds * 0.037) * 0.018;
  const sprites = streaksFor(time);
  const { floor, ceil, columns } = rain.mask;
  for (const drop of rain.drops) {
    if (drop.layer === 2 && !heavy) continue;
    if (drop.layer === 1 && !heavy && drop.gate > 0.78) continue;
    const pace = heavy ? 1.18 : 0.84;
    const lean = wind * (drop.layer === 0 ? 0.35 : drop.layer === 2 ? 1.35 : 0.9) + drop.lean;
    const speed = drop.speed * pace;
    drop.y += speed * dt;
    drop.x += speed * dt * lean;
    const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(drop.x)));
    const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(drop.y)));
    const ground = floor[ix];
    const outside = ground < 0 || drop.y > ground - 1 || drop.x < 590 || drop.x > 980 || !rain.mask.hits[iy * IMAGE_W + ix];
    if (outside) {
      const column = columns[Math.floor(Math.random() * columns.length)];
      drop.x = column;
      drop.y = ceil[column] - Math.random() * drop.length;
      continue;
    }
    const length = drop.length * (heavy ? 1.18 : 0.9);
    const base = heavy ? [0.46, 0.62, 0.78][drop.layer] : [0.4, 0.58, 0.66][drop.layer];
    const alpha = Math.min(0.84, base * (0.82 + drop.gate * 0.36) * (time === "night" ? 0.92 : 1));
    const sprite = drop.layer === 0 ? sprites.far : sprites.varied[Math.floor(drop.gate * sprites.varied.length) % sprites.varied.length];
    paintStreak(pen, sprite, drop.x, drop.y, lean, length, drop.width * (heavy ? 1.08 : 0.94), alpha);
  }
}

/** Grade the whole outdoor view, including the glass just above the sill. */
export async function gradeCottageNight(image: HTMLImageElement, shade: number) {
  const mask = await loadCottageMask();
  if (!mask) return null;
  const buffer = document.createElement("canvas");
  buffer.width = IMAGE_W;
  buffer.height = IMAGE_H;
  const pen = buffer.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const frame = pen.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const pixels = frame.data;
  for (let index = 0; index < mask.hits.length; index += 1) {
    if (!mask.hits[index]) {
      pixels[index * 4 + 3] = 0;
      continue;
    }
    const offset = index * 4;
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    if (red > 170 && green > 140 && blue < 120) continue;
    pixels[offset] = Math.round(red * shade);
    pixels[offset + 1] = Math.round(green * (shade + 0.04));
    pixels[offset + 2] = Math.round(blue * (shade + 0.1));
    pixels[offset + 3] = 255;
  }
  pen.putImageData(frame, 0, 0);
  return buffer;
}
