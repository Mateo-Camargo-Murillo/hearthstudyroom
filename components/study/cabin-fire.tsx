"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const X0 = 214;
const Y0 = 296;
const X1 = 386;
const Y1 = 434;
const BOX_W = X1 - X0;
const BOX_H = Y1 - Y0;
const SCALE = 2;
const NIGHT_PLATE = "/rooms/snowy-cabin.jpg";
const COUNT = 210;

type Flame = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  width: number;
  height: number;
  seed: number;
  tongue: boolean;
};

type Spark = { x: number; y: number; vy: number; vx: number; life: number; maxLife: number };

export function CabinFire({ motion, plateSrc }: { motion: LifeMotion; plateSrc: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;
    const color = document.createElement("canvas");
    color.width = BOX_W * SCALE;
    color.height = BOX_H * SCALE;
    const colorPen = color.getContext("2d");
    if (!colorPen) return;

    const flames = Array.from({ length: COUNT }, (_, index) => birth(index + 1, true));
    const sparks = Array.from({ length: 12 }, (_, index) => birthSpark(index + 2, true));
    let cover: HTMLCanvasElement | null = null;
    let stopped = false;
    let frames = 0;
    let last = performance.now();
    let clock = 0;
    let token = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    const loadId = ++token;
    void buildCover(plateSrc).then((next) => {
      if (!stopped && loadId === token) cover = next;
    }).catch(() => {
      cover = null;
    });

    const tick = (now: number) => {
      if (stopped) return;
      const mode = motionRef.current;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const placed = coverOf(canvas);
      view.setTransform(placed.dpr, 0, 0, placed.dpr, 0, 0);
      view.clearRect(0, 0, placed.boxW, placed.boxH);
      frames += mode === "off" ? 0 : 1;
      canvas.dataset.lifeFrames = String(frames);
      if (mode !== "off" && cover) {
        const calm = mode === "reduced" ? 0.4 : 1;
        clock += dt * (mode === "reduced" ? 0.45 : 1);
        step(flames, sparks, clock, dt, calm);
        paintFlames(colorPen, flames);
        view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);
        view.save();
        traceArch(view);
        view.clip();
        view.drawImage(cover, X0, Y0);
        const glow = 0.04 + 0.03 * noise(2.2, clock * 2.4);
        const light = view.createRadialGradient(304, 390, 10, 304, 380, 110);
        light.addColorStop(0, `rgba(255, 120, 30, ${glow})`);
        light.addColorStop(1, "rgba(255, 80, 10, 0)");
        view.fillStyle = light;
        view.fillRect(X0, Y0, BOX_W, BOX_H);
        view.drawImage(color, X0, Y0, BOX_W, BOX_H);
        drawSparks(view, sparks);
        view.restore();
      }
      requestAnimationFrame(tick);
    };
    const handle = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      token += 1;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [plateSrc]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[2] h-full w-full" aria-hidden data-life="cabin-fire" />;
}

function birth(salt: number, mature: boolean): Flame {
  const spread = (hash(salt * 1.7) + hash(salt * 4.1) + hash(salt * 9.3) - 1.5) / 1.5;
  const tongue = hash(salt * 2.3) < 0.6;
  const flame: Flame = {
    x: 300 + spread * (tongue ? 50 : 68),
    y: 414 + hash(salt * 6.4) * 8,
    vx: spread * 5,
    vy: -(34 + hash(salt * 3.3) * 42) * (tongue ? 1.75 : 1),
    maxLife: (0.5 + hash(salt * 5.5) * 0.6) * (tongue ? 0.72 : 1),
    life: 0,
    width: (1.8 + hash(salt * 8.1) * 2.4) * (tongue ? 0.75 : 1.25),
    height: (8 + hash(salt * 7.7) * 16) * (tongue ? 1.1 : 0.8),
    seed: hash(salt * 12.2),
    tongue,
  };
  flame.life = mature ? hash(salt * 2.9) * flame.maxLife : flame.maxLife;
  if (mature) {
    const age = flame.maxLife - flame.life;
    flame.y += flame.vy * age;
    flame.x += (hash(salt * 15.5) - 0.5) * 14 * age;
  }
  return flame;
}

function step(flames: Flame[], sparks: Spark[], time: number, dt: number, calm: number) {
  for (let i = 0; i < flames.length; i += 1) {
    const flame = flames[i];
    const curl = noise(flame.x * 0.08, flame.y * 0.09 + time * 1.3 + flame.seed * 4);
    flame.vx += (curl - 0.5) * 160 * calm * dt;
    flame.vx += (300 - flame.x) * 0.9 * dt;
    flame.vy += -16 * dt;
    flame.vx *= 0.96;
    flame.x += flame.vx * dt;
    flame.y += flame.vy * dt;
    flame.life -= dt;
    if (flame.life <= 0 || flame.y < 308 || flame.x < 224 || flame.x > 372) flames[i] = birth(time * 20 + i * 13 + flame.seed * 40, false);
  }
  for (let i = 0; i < sparks.length; i += 1) {
    const spark = sparks[i];
    spark.y += spark.vy * dt;
    spark.x += spark.vx * dt;
    spark.life -= dt;
    if (spark.life <= 0 || spark.y < 318) sparks[i] = birthSpark(time * 9 + i * 5, false);
  }
}

function paintFlames(pen: CanvasRenderingContext2D, flames: Flame[]) {
  pen.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  pen.clearRect(0, 0, BOX_W, BOX_H);
  pen.globalCompositeOperation = "source-over";
  for (const flame of flames) {
    const age = 1 - Math.max(flame.life, 0) / flame.maxLife;
    let fade = Math.sin(Math.min(1, age / 0.16) * Math.PI * 0.5);
    if (age > 0.55) fade *= Math.max(0, 1 - (age - 0.55) / 0.45);
    if (fade < 0.04) continue;
    const grow = Math.sin(Math.min(age, 1) * Math.PI);
    const rx = Math.max(0.8, flame.width * (0.55 + 0.35 * grow));
    const ry = Math.max(2.4, flame.height * (0.45 + 0.7 * grow));
    const green = Math.round(210 - age * 130);
    pen.save();
    pen.translate(flame.x - X0, flame.y - Y0);
    pen.scale(rx, ry);
    const body = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
    body.addColorStop(0, `rgba(255, ${green}, 24, ${0.42 * fade})`);
    body.addColorStop(0.55, `rgba(255, ${Math.max(50, green - 70)}, 8, ${0.22 * fade})`);
    body.addColorStop(1, "rgba(255, 60, 0, 0)");
    pen.fillStyle = body;
    pen.beginPath();
    pen.arc(0, 0, 1, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
  }
}

function birthSpark(salt: number, anywhere: boolean): Spark {
  return {
    x: 240 + hash(salt * 3.1) * 120,
    y: anywhere ? 340 + hash(salt * 8.4) * 70 : 412,
    vx: (hash(salt * 2.2) - 0.5) * 10,
    vy: -(14 + hash(salt * 6.6) * 18),
    maxLife: 0.7 + hash(salt * 4.4) * 0.8,
    life: anywhere ? hash(salt) * 0.6 : 0.7,
  };
}

function drawSparks(pen: CanvasRenderingContext2D, sparks: Spark[]) {
  for (const spark of sparks) {
    const life = Math.max(0, spark.life / spark.maxLife);
    pen.fillStyle = `rgba(255, 170, 60, ${0.55 * life})`;
    pen.beginPath();
    pen.arc(spark.x, spark.y, 0.7, 0, Math.PI * 2);
    pen.fill();
  }
}

async function buildCover(plateSrc: string) {
  const shown = await loadPlate(plateSrc);
  const night = plateSrc === NIGHT_PLATE ? shown : await loadPlate(NIGHT_PLATE);
  const mask = new Uint8Array(BOX_W * BOX_H);
  for (let y = 0; y < BOX_H; y += 1) {
    for (let x = 0; x < BOX_W; x += 1) {
      const ix = X0 + x;
      const iy = Y0 + y;
      if (iy > 416 || ix < 224 || ix > 360) continue;
      const index = (iy * IMAGE_W + ix) * 4;
      const red = night[index];
      const green = night[index + 1];
      const blue = night[index + 2];
      const hot = red > 230 && green > 165;
      const body = red > 175 && green > 60 && blue < 170 && red > blue + 28;
      if (hot || body) mask[y * BOX_W + x] = 1;
    }
  }
  const pixels = new Uint8ClampedArray(BOX_W * BOX_H * 4);
  for (let i = 0; i < mask.length; i += 1) {
    const plateIndex = ((Y0 + Math.floor(i / BOX_W)) * IMAGE_W + (X0 + (i % BOX_W))) * 4;
    const index = i * 4;
    pixels[index] = mask[i] ? 72 : shown[plateIndex];
    pixels[index + 1] = mask[i] ? 34 : shown[plateIndex + 1];
    pixels[index + 2] = mask[i] ? 10 : shown[plateIndex + 2];
    pixels[index + 3] = 255;
  }
  for (const radius of [7, 3]) {
    const blurred = boxBlur(pixels, BOX_W, BOX_H, radius);
    for (let i = 0; i < mask.length; i += 1) {
      if (!mask[i]) continue;
      const index = i * 4;
      pixels[index] = blurred[index];
      pixels[index + 1] = blurred[index + 1];
      pixels[index + 2] = blurred[index + 2];
    }
  }
  const cover = document.createElement("canvas");
  cover.width = BOX_W;
  cover.height = BOX_H;
  const pen = cover.getContext("2d");
  if (!pen) return cover;
  const image = pen.createImageData(BOX_W, BOX_H);
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i]) continue;
    const index = i * 4;
    image.data[index] = pixels[index];
    image.data[index + 1] = pixels[index + 1];
    image.data[index + 2] = pixels[index + 2];
    image.data[index + 3] = 230;
  }
  pen.putImageData(image, 0, 0);
  return cover;
}

function traceArch(pen: CanvasRenderingContext2D) {
  pen.beginPath();
  pen.moveTo(198, 444);
  pen.lineTo(198, 364);
  pen.quadraticCurveTo(214, 318, 262, 296);
  pen.quadraticCurveTo(312, 278, 364, 298);
  pen.quadraticCurveTo(400, 320, 406, 364);
  pen.lineTo(406, 444);
  pen.closePath();
}

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function noise(x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const v00 = hash(x0 * 19.1 + y0 * 47.7);
  const v10 = hash((x0 + 1) * 19.1 + y0 * 47.7);
  const v01 = hash(x0 * 19.1 + (y0 + 1) * 47.7);
  const v11 = hash((x0 + 1) * 19.1 + (y0 + 1) * 47.7);
  return v00 + (v10 - v00) * sx + (v01 - v00) * sy + (v00 - v10 - v01 + v11) * sx * sy;
}

function boxBlur(src: Uint8ClampedArray, width: number, height: number, radius: number) {
  const tmp = new Float32Array(width * height * 3);
  const dst = new Uint8ClampedArray(src.length);
  const span = radius * 2 + 1;
  for (let y = 0; y < height; y += 1) {
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let x = -radius; x <= radius; x += 1) {
      const sample = (y * width + Math.min(width - 1, Math.max(0, x))) * 4;
      red += src[sample];
      green += src[sample + 1];
      blue += src[sample + 2];
    }
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 3;
      tmp[at] = red / span;
      tmp[at + 1] = green / span;
      tmp[at + 2] = blue / span;
      const remove = (y * width + Math.min(width - 1, Math.max(0, x - radius))) * 4;
      const add = (y * width + Math.min(width - 1, Math.max(0, x + radius + 1))) * 4;
      red += src[add] - src[remove];
      green += src[add + 1] - src[remove + 1];
      blue += src[add + 2] - src[remove + 2];
    }
  }
  for (let x = 0; x < width; x += 1) {
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let y = -radius; y <= radius; y += 1) {
      const sample = (Math.min(height - 1, Math.max(0, y)) * width + x) * 3;
      red += tmp[sample];
      green += tmp[sample + 1];
      blue += tmp[sample + 2];
    }
    for (let y = 0; y < height; y += 1) {
      const index = (y * width + x) * 4;
      dst[index] = Math.round(red / span);
      dst[index + 1] = Math.round(green / span);
      dst[index + 2] = Math.round(blue / span);
      dst[index + 3] = 255;
      const remove = (Math.min(height - 1, Math.max(0, y - radius)) * width + x) * 3;
      const add = (Math.min(height - 1, Math.max(0, y + radius + 1)) * width + x) * 3;
      red += tmp[add] - tmp[remove];
      green += tmp[add + 1] - tmp[remove + 1];
      blue += tmp[add + 2] - tmp[remove + 2];
    }
  }
  return dst;
}

function loadPlate(src: string) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => {
    const plate = document.createElement("canvas");
    plate.width = IMAGE_W;
    plate.height = IMAGE_H;
    const pen = plate.getContext("2d", { willReadFrequently: true });
    if (!pen) return new Uint8ClampedArray(IMAGE_W * IMAGE_H * 4);
    pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
    return pen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  });
}

function coverOf(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const boxW = Math.max(1, rect.width);
  const boxH = Math.max(1, rect.height);
  const dpr = canvas.width / boxW;
  const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
  const offsetX = boxW * 0.5 - IMAGE_W * scale * 0.5;
  const offsetY = boxH * 0.6 - IMAGE_H * scale * 0.6;
  return { boxW, boxH, dpr, scale, offsetX, offsetY };
}
