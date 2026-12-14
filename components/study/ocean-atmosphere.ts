import type { TimeOfDay } from "@/lib/atmosphere";

const IMAGE_W = 1280;
const IMAGE_H = 720;

const MAIN_GLASS: Array<[number, number]> = [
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

export type OceanScene = {
  canvas: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  clock: number;
};

type OceanTint = {
  crest: string;
  trough: string;
  ripple: string;
  reflect: string;
};

function tintFor(time: TimeOfDay): OceanTint {
  if (time === "night") {
    return {
      crest: "186, 210, 228",
      trough: "8, 18, 36",
      ripple: "210, 224, 236",
      reflect: "rgba(214, 226, 238, 0.34)",
    };
  }
  if (time === "day") {
    return {
      crest: "236, 246, 248",
      trough: "28, 72, 92",
      ripple: "244, 250, 252",
      reflect: "rgba(255, 252, 240, 0.32)",
    };
  }
  return {
    crest: "255, 220, 176",
    trough: "62, 42, 48",
    ripple: "255, 232, 198",
    reflect: "rgba(255, 196, 132, 0.34)",
  };
}

function waterMask(gate: Uint8ClampedArray) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const image = pen.createImageData(IMAGE_W, IMAGE_H);
  for (let index = 0; index < IMAGE_W * IMAGE_H; index += 1) {
    const offset = index * 4;
    if (gate[offset] < 8 || gate[offset] < gate[offset + 1]) continue;
    image.data[offset] = 255;
    image.data[offset + 1] = 255;
    image.data[offset + 2] = 255;
    image.data[offset + 3] = gate[offset + 2];
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

export function createOceanScene(image: HTMLImageElement): OceanScene | null {
  const plate = document.createElement("canvas");
  plate.width = IMAGE_W;
  plate.height = IMAGE_H;
  const pen = plate.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const frame = pen.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const gate = buildGate(frame.data);
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  if (!canvas.getContext("2d")) return null;
  return { canvas, mask: waterMask(gate), clock: 0 };
}

function clipGlass(pen: CanvasRenderingContext2D) {
  pen.beginPath();
  pen.moveTo(MAIN_GLASS[0][0], MAIN_GLASS[0][1]);
  for (let i = 1; i < MAIN_GLASS.length; i += 1) pen.lineTo(MAIN_GLASS[i][0], MAIN_GLASS[i][1]);
  pen.closePath();
  pen.rect(554, 52, 72, 356);
  pen.clip();
}

function swellY(x: number, base: number, clock: number, depth: number, index: number) {
  const travel = clock * (0.34 + depth * 0.42) + index * 0.85;
  const amp = 1.6 + depth * 5.2;
  return base
    + Math.sin(x * 0.012 + travel) * amp
    + Math.sin(x * 0.027 - travel * 0.72 + index) * amp * 0.38
    + Math.sin(x * 0.006 + clock * 0.18 + index * 0.4) * amp * 0.22;
}

function drawSwells(pen: CanvasRenderingContext2D, clock: number, time: TimeOfDay) {
  const tint = tintFor(time);
  pen.lineCap = "round";
  pen.lineJoin = "round";
  for (let index = 0; index < 16; index += 1) {
    const depth = index / 15;
    const span = 168;
    const base = 296 + ((index * 11.4 + clock * (7.5 + depth * 9)) % span);
    if (base > 468) continue;
    const fade = Math.min(1, (base - 292) / 18) * Math.min(1, (466 - base) / 22);
    if (fade <= 0.02) continue;
    pen.beginPath();
    for (let x = 542; x <= 1204; x += 7) {
      const y = swellY(x, base, clock, depth, index);
      if (x === 542) pen.moveTo(x, y);
      else pen.lineTo(x, y);
    }
    pen.strokeStyle = `rgba(${tint.trough}, ${(0.16 + depth * 0.12) * fade})`;
    pen.lineWidth = 2.4 + depth * 2.6;
    pen.stroke();
    pen.beginPath();
    for (let x = 542; x <= 1204; x += 7) {
      const y = swellY(x, base, clock, depth, index) - (1.1 + depth * 1.4);
      if (x === 542) pen.moveTo(x, y);
      else pen.lineTo(x, y);
    }
    pen.strokeStyle = `rgba(${tint.crest}, ${(0.28 + depth * 0.28) * fade})`;
    pen.lineWidth = 1.3 + depth * 1.8;
    pen.stroke();
  }

  for (let index = 0; index < 26; index += 1) {
    const depth = (index % 8) / 7;
    const x = 548 + ((index * 29 + clock * (10 + depth * 16)) % 650);
    const y = 312 + depth * 138 + Math.sin(clock * 0.9 + index * 0.7) * (1.2 + depth * 2.2);
    const width = 16 + depth * 18;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(x + width * 0.5, y - 1.4 - depth * 1.6, x + width, y + Math.sin(clock + index) * 0.6);
    pen.strokeStyle = `rgba(${tint.ripple}, ${0.16 + depth * 0.18})`;
    pen.lineWidth = 1 + depth * 0.6;
    pen.stroke();
  }

  const slide = Math.sin(clock * 0.32) * 36 + Math.sin(clock * 0.13) * 14;
  const glow = pen.createLinearGradient(740 + slide, 324, 1010 + slide, 448);
  glow.addColorStop(0, "rgba(255,255,255,0)");
  glow.addColorStop(0.48, tint.reflect);
  glow.addColorStop(1, "rgba(255,255,255,0)");
  pen.globalAlpha = 0.55 + Math.sin(clock * 0.48) * 0.12;
  pen.fillStyle = glow;
  pen.fillRect(690, 318, 480, 150);
  pen.globalAlpha = 1;
}

export function drawOcean(pen: CanvasRenderingContext2D, scene: OceanScene, dt: number, time: TimeOfDay = "sunset") {
  scene.clock += dt;
  const layer = scene.canvas.getContext("2d");
  if (!layer) return;
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalAlpha = 1;
  layer.globalCompositeOperation = "source-over";
  layer.clearRect(0, 0, IMAGE_W, IMAGE_H);
  layer.save();
  clipGlass(layer);
  drawSwells(layer, scene.clock, time);
  layer.restore();
  layer.globalCompositeOperation = "destination-in";
  layer.drawImage(scene.mask, 0, 0);
  layer.globalCompositeOperation = "source-over";

  pen.save();
  clipGlass(pen);
  pen.drawImage(scene.canvas, 0, 0, IMAGE_W, IMAGE_H);
  pen.restore();
}

export function releaseOcean(scene: OceanScene | null) {
  if (!scene) return;
  scene.canvas.width = 0;
  scene.canvas.height = 0;
  scene.mask.width = 0;
  scene.mask.height = 0;
}

function buildGate(pixels: Uint8ClampedArray) {
  const sky = new Uint8Array(IMAGE_W * IMAGE_H);
  const water = new Uint8Array(IMAGE_W * IMAGE_H);
  const solid = new Uint8Array(IMAGE_W * IMAGE_H);
  let skyLum = 0;
  let skyCount = 0;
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
      const horizon = horizonAt(x);
      const index = y * IMAGE_W + x;
      if (y < horizon - 3) {
        sky[index] = 1;
        skyLum += (red + green + blue) / 3;
        skyCount += 1;
      } else if (y > horizon + 5 && blue > red + 8 && blue > 42 && green > 30 && green < blue + 48) {
        water[index] = 1;
      }
    }
  }
  const held = dilate(solid, 6);
  for (let index = 0; index < held.length; index += 1) {
    if (!held[index]) continue;
    sky[index] = 0;
    water[index] = 0;
  }
  const night = skyCount > 1000 && skyLum / skyCount < 90;
  const skyDist = chamfer(sky);
  const waterDist = chamfer(water);
  const gate = new Uint8ClampedArray(IMAGE_W * IMAGE_H * 4);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      const offset = index * 4;
      const horizon = horizonAt(x);
      if (water[index]) {
        const below = y - (horizon + 4);
        const depth = Math.min(1, Math.max(0, below / 120));
        const amp = Math.min(1, Math.max(0.22, skyEase(depth) * Math.min(1, waterDist[index] / 9)));
        const cover = Math.min(1, waterDist[index] / 4.5) * Math.min(1, amp / 0.05);
        gate[offset] = Math.round(amp * 255);
        gate[offset + 2] = Math.round(cover * 255);
        gate[offset + 3] = 255;
      } else if (sky[index]) {
        const above = horizon - 4 - y;
        const lift = Math.min(1, Math.max(0, above / 96));
        const amp = lift * Math.min(1, skyDist[index] / 34);
        const cover = Math.min(1, skyDist[index] / 5) * Math.min(1, amp / 0.04);
        gate[offset + 1] = Math.round(amp * 255);
        gate[offset + 2] = Math.round(cover * 255);
        gate[offset + 3] = 255;
      }
    }
  }
  if (night) protectNight(pixels, sky, gate);
  return gate;
}

function protectNight(pixels: Uint8ClampedArray, sky: Uint8Array, gate: Uint8ClampedArray) {
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = 0; y < 320; y += 1) {
    for (let x = 640; x < 1220; x += 1) {
      if (!sky[y * IMAGE_W + x]) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 168) continue;
      sumX += x;
      sumY += y;
      count += 1;
    }
  }
  const moonX = count > 20 ? sumX / count : -1;
  const moonY = count > 20 ? sumY / count : -1;
  const moonInner = 34;
  const moonOuter = 96;
  if (moonX > 0) {
    const r0 = Math.max(0, Math.floor(moonY - moonOuter));
    const r1 = Math.min(IMAGE_H - 1, Math.ceil(moonY + moonOuter));
    const c0 = Math.max(0, Math.floor(moonX - moonOuter));
    const c1 = Math.min(IMAGE_W - 1, Math.ceil(moonX + moonOuter));
    for (let y = r0; y <= r1; y += 1) {
      for (let x = c0; x <= c1; x += 1) {
        const dx = x - moonX;
        const dy = y - moonY;
        const dist = Math.hypot(dx, dy);
        if (dist > moonOuter) continue;
        const t = dist <= moonInner ? 0 : (dist - moonInner) / (moonOuter - moonInner);
        const keep = t * t * (3 - 2 * t);
        const offset = (y * IMAGE_W + x) * 4;
        gate[offset + 1] = Math.round(gate[offset + 1] * keep);
        gate[offset + 2] = Math.round(gate[offset + 2] * keep);
      }
    }
  }
  for (let y = 2; y < IMAGE_H - 2; y += 1) {
    for (let x = 2; x < IMAGE_W - 2; x += 1) {
      const index = y * IMAGE_W + x;
      if (!sky[index]) continue;
      if (moonX > 0 && Math.hypot(x - moonX, y - moonY) < moonOuter) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 72) continue;
      const around = (pixelLum(pixels, x - 2, y) + pixelLum(pixels, x + 2, y) + pixelLum(pixels, x, y - 2) + pixelLum(pixels, x, y + 2)) / 4;
      if (lum < around + 18) continue;
      const fill = dimNeighbor(pixels, x, y);
      pixels[offset] = fill[0];
      pixels[offset + 1] = fill[1];
      pixels[offset + 2] = fill[2];
      gate[offset + 1] = 0;
      gate[offset + 2] = 0;
    }
  }
}

function pixelLum(pixels: Uint8ClampedArray, x: number, y: number) {
  const offset = (y * IMAGE_W + x) * 4;
  return (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
}

function dimNeighbor(pixels: Uint8ClampedArray, x: number, y: number) {
  for (let yy = y - 3; yy <= y + 3; yy += 1) {
    for (let xx = x - 3; xx <= x + 3; xx += 1) {
      if (xx < 0 || yy < 0 || xx >= IMAGE_W || yy >= IMAGE_H) continue;
      const offset = (yy * IMAGE_W + xx) * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 80) return [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
    }
  }
  return [6, 24, 58];
}

function skyEase(depth: number) {
  return depth ** 0.68;
}

function inGlass(x: number, y: number) {
  if (x >= 554 && x <= 626 && y >= 52 && y <= 408) return true;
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

function blocked(red: number, green: number, blue: number, x: number, y: number) {
  if (green > red + 4 && green >= blue && green > 42 && red < 185) return true;
  if (blue < 108 && red > blue + 24 && red > 55 && green > 35 && green < 190) return true;
  if (x < 660 && y > 300 && blue + 14 < Math.max(red, green) && blue < 190 && red > 90) return true;
  return false;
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

function chamfer(mask: Uint8Array) {
  const dist = new Float32Array(IMAGE_W * IMAGE_H);
  dist.fill(1e5);
  for (let index = 0; index < mask.length; index += 1) if (!mask[index]) dist[index] = 0;
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      if (dist[index] === 0) continue;
      let best = dist[index];
      if (x > 0) best = Math.min(best, dist[index - 1] + 1);
      if (y > 0) best = Math.min(best, dist[index - IMAGE_W] + 1);
      if (x > 0 && y > 0) best = Math.min(best, dist[index - IMAGE_W - 1] + 1.41);
      if (x + 1 < IMAGE_W && y > 0) best = Math.min(best, dist[index - IMAGE_W + 1] + 1.41);
      dist[index] = best;
    }
  }
  for (let y = IMAGE_H - 1; y >= 0; y -= 1) {
    for (let x = IMAGE_W - 1; x >= 0; x -= 1) {
      const index = y * IMAGE_W + x;
      if (dist[index] === 0) continue;
      let best = dist[index];
      if (x + 1 < IMAGE_W) best = Math.min(best, dist[index + 1] + 1);
      if (y + 1 < IMAGE_H) best = Math.min(best, dist[index + IMAGE_W] + 1);
      if (x + 1 < IMAGE_W && y + 1 < IMAGE_H) best = Math.min(best, dist[index + IMAGE_W + 1] + 1.41);
      if (x > 0 && y + 1 < IMAGE_H) best = Math.min(best, dist[index + IMAGE_W - 1] + 1.41);
      dist[index] = best;
    }
  }
  return dist;
}
