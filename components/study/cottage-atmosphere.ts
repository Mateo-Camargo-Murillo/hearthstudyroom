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

function extendsOutdoor(red: number, green: number, blue: number) {
  if (woodPixel(red, green, blue) || palePixel(red, green, blue) || framePixel(red, green, blue)) return false;
  return green + 10 >= red && green > 40 && blue < 150;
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
  const base = new Uint8Array(IMAGE_W * IMAGE_H);
  const wood = new Uint8Array(IMAGE_W * IMAGE_H);
  const pale = new Uint8Array(IMAGE_W * IMAGE_H);
  const y0 = 140;
  const y1 = 495;
  const x0 = 600;
  const x1 = 960;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const index = y * IMAGE_W + x;
      if (woodPixel(red, green, blue)) {
        wood[index] = 1;
        continue;
      }
      if (palePixel(red, green, blue)) pale[index] = 1;
      const lum = (red + green + blue) / 3;
      const foliage = green + 8 >= red && green > 48 && blue < 160;
      const bright = lum > 185 && green > 150 && !pale[index];
      if (foliage || bright) base[index] = 1;
    }
  }
  const closed = closeMask(base, 8);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!closed[index] || wood[index]) {
        closed[index] = 0;
        continue;
      }
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      // Side curtains are pale. The bright centre of the glass is the sky and stays.
      if (pale[index] && (x < 668 || x >= 925)) closed[index] = 0;
      // The right jamb is darker than the sunlit leaves, so the strict wood test misses it.
      if (x >= 908 && framePixel(red, green, blue)) closed[index] = 0;
    }
  }
  const body = largestRegions(closed, 350);
  const hits = erode(body);
  for (let x = x0; x < x1; x += 1) {
    let bottom = -1;
    for (let y = y0; y < y1; y += 1) {
      if (hits[y * IMAGE_W + x]) bottom = y;
    }
    if (bottom < 0) continue;
    for (let y = bottom + 1; y < y1; y += 1) {
      const offset = (y * IMAGE_W + x) * 4;
      if (!extendsOutdoor(pixels[offset], pixels[offset + 1], pixels[offset + 2])) break;
      hits[y * IMAGE_W + x] = 1;
    }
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

function closeMask(source: Uint8Array, radius: number) {
  return erodeCircle(dilate(source, radius), radius);
}

function dilate(source: Uint8Array, radius: number) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const reach = radius * radius;
  for (let y = 140; y < 495; y += 1) {
    for (let x = 600; x < 960; x += 1) {
      if (!source[y * IMAGE_W + x]) continue;
      const yStart = Math.max(0, y - radius);
      const yEnd = Math.min(IMAGE_H - 1, y + radius);
      const xStart = Math.max(0, x - radius);
      const xEnd = Math.min(IMAGE_W - 1, x + radius);
      for (let yy = yStart; yy <= yEnd; yy += 1) {
        const dy = yy - y;
        const row = yy * IMAGE_W;
        for (let xx = xStart; xx <= xEnd; xx += 1) {
          const dx = xx - x;
          if (dx * dx + dy * dy <= reach) out[row + xx] = 1;
        }
      }
    }
  }
  return out;
}

function erodeCircle(source: Uint8Array, radius: number) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const reach = radius * radius;
  const yStart = 140;
  const yEnd = 494;
  const xStart = 600;
  const xEnd = 959;
  for (let y = yStart; y <= yEnd; y += 1) {
    for (let x = xStart; x <= xEnd; x += 1) {
      if (!source[y * IMAGE_W + x]) continue;
      let keep = true;
      for (let dy = -radius; dy <= radius && keep; dy += 1) {
        const row = (y + dy) * IMAGE_W;
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (dx * dx + dy * dy > reach) continue;
          const yy = y + dy;
          const xx = x + dx;
          if (yy < 0 || xx < 0 || yy >= IMAGE_H || xx >= IMAGE_W || !source[row + xx]) {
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

function erode(source: Uint8Array, radius = 1) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const yStart = Math.max(radius, 120);
  const yEnd = Math.min(IMAGE_H - 1 - radius, 540);
  const xStart = Math.max(radius, 560);
  const xEnd = Math.min(IMAGE_W - 1 - radius, 1020);
  for (let y = yStart; y <= yEnd; y += 1) {
    for (let x = xStart; x <= xEnd; x += 1) {
      const index = y * IMAGE_W + x;
      if (!source[index]) continue;
      let keep = true;
      for (let dy = -radius; dy <= radius && keep; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (!source[(y + dy) * IMAGE_W + x + dx]) {
            keep = false;
            break;
          }
        }
      }
      if (keep) out[index] = 1;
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
    const ground = floor[ix];
    if (ground < 0 || drop.y > ground + 2 || drop.x < 590 || drop.x > 980) {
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
