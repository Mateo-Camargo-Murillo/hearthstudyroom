import type { TimeOfDay } from "@/lib/atmosphere";

const IMAGE_W = 1280;
const IMAGE_H = 720;

/** Glass only, inset from the muntins and stopped above the sill. x0, y0, x1, y1 in the 1280×720 plate. */
const PANES: ReadonlyArray<readonly [number, number, number, number]> = [
  [6, 16, 46, 44],
  [6, 66, 46, 152],
  [6, 176, 46, 246],
  [140, 16, 214, 78],
  [136, 98, 218, 206],
  [136, 224, 218, 302],
  [240, 20, 304, 100],
  [236, 118, 308, 218],
  [236, 236, 308, 310],
  [372, 54, 408, 128],
  [372, 146, 408, 230],
  [372, 254, 408, 306],
  [422, 58, 448, 132],
  [422, 150, 448, 234],
  [422, 256, 448, 306],
];

export type AutumnMask = {
  outdoor: HTMLCanvasElement;
  hits: Uint8Array;
  ceil: Int16Array;
  floor: Int16Array;
  columns: number[];
};

type AutumnDrop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  lean: number;
  layer: 0 | 1 | 2;
  gate: number;
};

type AutumnLeaf = {
  x: number;
  y: number;
  speed: number;
  size: number;
  spin: number;
  angle: number;
  sway: number;
  phase: number;
  tone: 0 | 1 | 2;
};

export type AutumnLife = {
  mask: AutumnMask;
  drops: AutumnDrop[];
  leaves: AutumnLeaf[];
};

let maskTask: Promise<AutumnMask | null> | null = null;

export function loadAutumnMask() {
  maskTask ??= buildAutumnMask();
  return maskTask;
}

async function buildAutumnMask(): Promise<AutumnMask | null> {
  const hits = new Uint8Array(IMAGE_W * IMAGE_H);
  for (const [x0, y0, x1, y1] of PANES) {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) hits[y * IMAGE_W + x] = 1;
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
  if (columns.length === 0) return null;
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

function place(mask: AutumnMask, along: "top" | "any") {
  const column = mask.columns[Math.floor(Math.random() * mask.columns.length)];
  const top = mask.ceil[column];
  const bottom = mask.floor[column];
  const y = along === "top" || bottom <= top ? top - Math.random() * 30 : top + Math.random() * (bottom - top);
  return { x: column + (Math.random() - 0.5) * 1.5, y };
}

export function createAutumnLife(mask: AutumnMask): AutumnLife {
  const drops: AutumnDrop[] = [];
  const addDrops = (count: number, layer: 0 | 1 | 2) => {
    for (let index = 0; index < count; index += 1) {
      const far = layer === 0;
      const near = layer === 2;
      const spot = place(mask, "any");
      drops.push({
        x: spot.x,
        y: spot.y,
        speed: far ? 90 + Math.random() * 70 : near ? 380 + Math.random() * 170 : 200 + Math.random() * 130,
        length: far ? 6 + Math.random() * 8 : near ? 16 + Math.random() * 16 : 10 + Math.random() * 12,
        width: far ? 1.5 + Math.random() * 0.9 : near ? 1.05 + Math.random() * 0.65 : 1.2 + Math.random() * 0.7,
        lean: (Math.random() - 0.5) * (far ? 0.05 : near ? 0.22 : 0.12),
        layer,
        gate: Math.random(),
      });
    }
  };
  addDrops(420, 0);
  addDrops(210, 1);
  addDrops(84, 2);
  const leaves: AutumnLeaf[] = [];
  for (let index = 0; index < 34; index += 1) {
    const spot = place(mask, "any");
    leaves.push({
      x: spot.x,
      y: spot.y,
      speed: 16 + Math.random() * 28,
      size: 0.55 + Math.random() * 1.15,
      spin: (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 1.1),
      angle: Math.random() * Math.PI * 2,
      sway: 8 + Math.random() * 22,
      phase: Math.random() * Math.PI * 2,
      tone: (index % 3) as 0 | 1 | 2,
    });
  }
  return { mask, drops, leaves };
}

type StreakSprite = { canvas: HTMLCanvasElement };
type StreakSet = { far: StreakSprite; varied: StreakSprite[] };

const streakSprites = new Map<TimeOfDay, StreakSet>();

function makeStreak(
  body: readonly [number, number, number],
  head: readonly [number, number, number],
  peak: number,
  tip: number,
  soft: boolean,
): StreakSprite {
  const width = soft ? 18 : 10;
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
  fade.addColorStop(Math.max(0.04, peak - 0.34), `rgba(${red}, ${green}, ${blue}, ${soft ? 0.4 : 0.68})`);
  fade.addColorStop(peak, `rgba(${headRed}, ${headGreen}, ${headBlue}, ${soft ? 0.55 : 0.5 + tip * 0.4})`);
  fade.addColorStop(Math.min(0.98, peak + 0.08), `rgba(${headRed}, ${headGreen}, ${headBlue}, ${tip * (soft ? 0.16 : 0.42)})`);
  fade.addColorStop(1, `rgba(${headRed}, ${headGreen}, ${headBlue}, 0)`);
  ink.fillStyle = fade;
  ink.fillRect(0, 0, width, height);
  const round = ink.createLinearGradient(0, 0, width, 0);
  round.addColorStop(0, "rgba(0, 0, 0, 0)");
  round.addColorStop(soft ? 0.24 : 0.34, "rgba(0, 0, 0, 0.45)");
  round.addColorStop(0.5, "rgba(0, 0, 0, 1)");
  round.addColorStop(soft ? 0.76 : 0.66, "rgba(0, 0, 0, 0.45)");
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
    ? { body: [92, 42, 20] as const, head: [158, 82, 40] as const }
    : time === "night"
      ? { body: [138, 156, 172] as const, head: [188, 204, 216] as const }
      : { body: [22, 34, 28] as const, head: [48, 68, 54] as const };
  const made: StreakSet = {
    far: makeStreak(tone.body, tone.body, 0.58, 0, true),
    varied: [
      makeStreak(tone.body, tone.head, 0.9, 0.8, false),
      makeStreak(tone.body, tone.head, 0.72, 0.4, false),
      makeStreak(tone.body, tone.head, 0.84, 0.18, false),
    ],
  };
  streakSprites.set(time, made);
  return made;
}

function paintStreak(
  pen: CanvasRenderingContext2D,
  sprite: StreakSprite,
  x: number,
  y: number,
  lean: number,
  length: number,
  width: number,
  alpha: number,
) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(-Math.atan(lean));
  pen.globalAlpha = alpha;
  pen.drawImage(sprite.canvas, -width / 2, -length, width, length);
  pen.restore();
}

const LEAF_TONES: Record<TimeOfDay, Array<readonly [number, number, number]>> = {
  day: [[168, 64, 24], [186, 122, 36], [112, 58, 24]],
  sunset: [[176, 70, 28], [198, 118, 40], [124, 62, 26]],
  night: [[206, 118, 58], [214, 164, 78], [168, 112, 62]],
};

function paintLeaf(pen: CanvasRenderingContext2D, leaf: AutumnLeaf, time: TimeOfDay, alpha: number) {
  const [red, green, blue] = LEAF_TONES[time][leaf.tone];
  const length = 7.2 * leaf.size;
  const width = 3.1 * leaf.size;
  pen.save();
  pen.translate(leaf.x, leaf.y);
  pen.rotate(leaf.angle);
  pen.globalAlpha = alpha;
  pen.fillStyle = `rgba(${red}, ${green}, ${blue}, 1)`;
  pen.beginPath();
  pen.moveTo(0, -length);
  pen.bezierCurveTo(width, -length * 0.35, width * 0.72, length * 0.45, 0, length);
  pen.bezierCurveTo(-width * 0.72, length * 0.45, -width, -length * 0.35, 0, -length);
  pen.fill();
  pen.strokeStyle = `rgba(${Math.max(0, red - 40)}, ${Math.max(0, green - 30)}, ${Math.max(0, blue - 16)}, 0.7)`;
  pen.lineWidth = Math.max(0.4, leaf.size * 0.35);
  pen.beginPath();
  pen.moveTo(0, -length * 0.62);
  pen.lineTo(0, length * 0.62);
  pen.stroke();
  pen.restore();
}

function columnOf(mask: AutumnMask, x: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  return { ix, bottom: mask.floor[ix] };
}

function onGlass(mask: AutumnMask, x: number, y: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(IMAGE_H - 1, Math.round(y)));
  return mask.hits[iy * IMAGE_W + ix] === 1;
}

/** How many pixels of this pane sit directly above the drop, so a streak cannot cross a muntin. */
function glassAbove(mask: AutumnMask, x: number, y: number) {
  const ix = Math.max(0, Math.min(IMAGE_W - 1, Math.round(x)));
  let row = Math.round(y);
  let span = 0;
  while (row > 0 && mask.hits[(row - 1) * IMAGE_W + ix] === 1) {
    row -= 1;
    span += 1;
  }
  return span;
}

export function drawAutumnLife(
  pen: CanvasRenderingContext2D,
  life: AutumnLife,
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
) {
  const { mask } = life;
  if (mask.columns.length === 0) return;
  const heavy = amount > 0.7;
  const wind = 0.04 + Math.sin(seconds * 0.13) * (heavy ? 0.05 : 0.026) + Math.sin(seconds * 0.037) * 0.016;
  if (amount > 0) {
    const sprites = streaksFor(time);
    for (const drop of life.drops) {
      if (drop.layer === 2 && !heavy) continue;
      if (drop.layer === 1 && !heavy && drop.gate > 0.72) continue;
      const pace = heavy ? 1.16 : 0.78;
      const lean = wind * (drop.layer === 0 ? 0.35 : drop.layer === 2 ? 0.7 : 0.5) + drop.lean * 0.6;
      const speed = drop.speed * pace;
      drop.y += speed * dt;
      drop.x += speed * dt * lean;
      const span = columnOf(mask, drop.x);
      if (span.bottom < 0 || drop.y > span.bottom) {
        const spot = place(mask, "top");
        drop.x = spot.x;
        drop.y = spot.y - Math.random() * drop.length;
        continue;
      }
      if (!onGlass(mask, drop.x, drop.y)) continue;
      const theta = Math.atan(lean);
      let length = Math.min(drop.length * (heavy ? 1.05 : 0.84), glassAbove(mask, drop.x, drop.y) - 2);
      while (length > 5) {
        const tipX = drop.x - length * Math.sin(theta);
        const tipY = drop.y - length * Math.cos(theta);
        if (onGlass(mask, tipX, tipY) && onGlass(mask, (drop.x + tipX) / 2, (drop.y + tipY) / 2)) break;
        length -= 3;
      }
      if (length < 5) continue;
      const base = heavy ? [0.42, 0.6, 0.76][drop.layer] : [0.34, 0.5, 0.58][drop.layer];
      const alpha = Math.min(0.82, base * (0.84 + drop.gate * 0.32));
      const sprite = drop.layer === 0 ? sprites.far : sprites.varied[Math.floor(drop.gate * sprites.varied.length) % sprites.varied.length];
      paintStreak(pen, sprite, drop.x, drop.y, lean, length, drop.width * (heavy ? 1.05 : 0.9), alpha);
    }
  }
  const breeze = Math.sin(seconds * 0.35) * 10 + Math.sin(seconds * 0.11) * 6;
  for (const leaf of life.leaves) {
    const drift = breeze + Math.sin(seconds * 0.8 + leaf.phase) * leaf.sway;
    leaf.y += leaf.speed * dt;
    leaf.x += drift * dt;
    leaf.angle += leaf.spin * dt;
    const span = columnOf(mask, leaf.x);
    if (span.bottom < 0 || leaf.y > span.bottom) {
      const spot = place(mask, "top");
      leaf.x = spot.x;
      leaf.y = spot.y;
      continue;
    }
    const pad = 5 + leaf.size * 5;
    if (!onGlass(mask, leaf.x, leaf.y) || !onGlass(mask, leaf.x - pad, leaf.y) || !onGlass(mask, leaf.x + pad, leaf.y) || !onGlass(mask, leaf.x, leaf.y - pad) || !onGlass(mask, leaf.x, leaf.y + pad)) continue;
    paintLeaf(pen, leaf, time, time === "night" ? 0.9 : 0.82);
  }
}
