"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const X0 = 210;
const Y0 = 292;
const X1 = 390;
const Y1 = 432;
const BOX_W = X1 - X0;
const BOX_H = Y1 - Y0;

type Spark = { x: number; y: number; vx: number; vy: number; life: number; maxLife: number };

/** Moves the painted flame upward. The coals and logs at the bottom stay put. */
export function CabinFire({ motion, plateSrc }: { motion: LifeMotion; plateSrc: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;
    const sprite = document.createElement("canvas");
    sprite.width = BOX_W;
    sprite.height = BOX_H;
    const spritePen = sprite.getContext("2d");
    if (!spritePen) return;
    const frame = spritePen.createImageData(BOX_W, BOX_H);

    let plate: Uint8ClampedArray | null = null;
    let stopped = false;
    let frames = 0;
    let last = performance.now();
    let clock = 0;
    const sparks = Array.from({ length: 8 }, (_, index) => birthSpark(index + 1, true));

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

    const image = new Image();
    image.src = plateSrc;
    void image.decode().then(() => {
      if (stopped) return;
      const copy = document.createElement("canvas");
      copy.width = IMAGE_W;
      copy.height = IMAGE_H;
      const pen = copy.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
      plate = pen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
    }).catch(() => {
      plate = null;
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
      if (mode !== "off" && plate) {
        const calm = mode === "reduced" ? 0.35 : 1;
        clock += dt * (mode === "reduced" ? 0.4 : 1);
        paintFlame(frame, plate, clock, calm);
        spritePen.putImageData(frame, 0, 0);
        stepSparks(sparks, dt * calm);
        view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);
        view.save();
        traceArch(view);
        view.clip();
        view.drawImage(sprite, X0, Y0);
        drawSparks(view, sparks);
        view.restore();
      }
      requestAnimationFrame(tick);
    };
    const handle = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [plateSrc]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[2] h-full w-full" aria-hidden data-life="cabin-fire" />;
}

function paintFlame(frame: ImageData, plate: Uint8ClampedArray, time: number, calm: number) {
  const data = frame.data;
  for (let y = 0; y < BOX_H; y += 1) {
    const up = Math.max(0, (BOX_H - 18 - y) / (BOX_H - 18));
    const fade = up > 0.9 ? (1 - up) / 0.1 : 1;
    for (let x = 0; x < BOX_W; x += 1) {
      const index = (y * BOX_W + x) * 4;
      const still = read(plate, X0 + x, Y0 + y);
      if (y > BOX_H - 18 || fade <= 0) {
        write(data, index, still, 255);
        continue;
      }
      const broad = noise(x * 0.045, y * 0.05 + time * 1.1);
      const fine = noise(x * 0.09 + 3.3, y * 0.12 + time * 1.8);
      const dx = (broad - 0.5) * 14 * up * calm;
      const dy = (6 + fine * 22) * up * up * calm;
      const moved = sample(plate, X0 + x + dx, Y0 + y + dy);
      write(data, index, mix(still, moved, fade), 255);
    }
  }
}

function read(plate: Uint8ClampedArray, x: number, y: number) {
  const index = (Math.round(y) * IMAGE_W + Math.round(x)) * 4;
  return [plate[index], plate[index + 1], plate[index + 2]];
}

function sample(plate: Uint8ClampedArray, x: number, y: number) {
  const sx = Math.min(IMAGE_W - 1.001, Math.max(0, x));
  const sy = Math.min(IMAGE_H - 1.001, Math.max(0, y));
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const tx = sx - x0;
  const ty = sy - y0;
  const x1 = Math.min(IMAGE_W - 1, x0 + 1);
  const y1 = Math.min(IMAGE_H - 1, y0 + 1);
  const a = read(plate, x0, y0);
  const b = read(plate, x1, y0);
  const c = read(plate, x0, y1);
  const d = read(plate, x1, y1);
  return [0, 1, 2].map((channel) => (
    a[channel] * (1 - tx) * (1 - ty)
    + b[channel] * tx * (1 - ty)
    + c[channel] * (1 - tx) * ty
    + d[channel] * tx * ty
  ));
}

function mix(still: number[], moved: number[], amount: number) {
  return [0, 1, 2].map((channel) => still[channel] * (1 - amount) + moved[channel] * amount);
}

function write(data: Uint8ClampedArray, index: number, color: number[], alpha: number) {
  data[index] = color[0];
  data[index + 1] = color[1];
  data[index + 2] = color[2];
  data[index + 3] = alpha;
}

function birthSpark(salt: number, anywhere: boolean): Spark {
  return {
    x: 236 + hash(salt * 3.2) * 130,
    y: anywhere ? 340 + hash(salt * 6.1) * 70 : 410,
    vx: (hash(salt * 2.4) - 0.5) * 8,
    vy: -(12 + hash(salt * 5.5) * 16),
    maxLife: 0.6 + hash(salt * 4.2) * 0.7,
    life: anywhere ? hash(salt) * 0.5 : 0.6,
  };
}

function stepSparks(sparks: Spark[], dt: number) {
  for (let i = 0; i < sparks.length; i += 1) {
    const spark = sparks[i];
    spark.y += spark.vy * dt;
    spark.x += spark.vx * dt;
    spark.life -= dt;
    if (spark.life <= 0 || spark.y < 320) sparks[i] = birthSpark(spark.x * 2 + i, false);
  }
}

function drawSparks(pen: CanvasRenderingContext2D, sparks: Spark[]) {
  for (const spark of sparks) {
    const life = Math.max(0, spark.life / spark.maxLife);
    pen.fillStyle = `rgba(255, 176, 64, ${0.4 * life})`;
    pen.beginPath();
    pen.arc(spark.x, spark.y, 0.55, 0, Math.PI * 2);
    pen.fill();
  }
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
