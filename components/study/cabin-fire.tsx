"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const X0 = 188;
const Y0 = 278;
const X1 = 416;
const Y1 = 452;
const BOX_W = X1 - X0;
const BOX_H = Y1 - Y0;

type Ember = { x: number; y: number; speed: number; sway: number; phase: number; size: number };

/** The stone opening, traced inside the arch so the mantel and irons stay still. */
function fillArch(pen: CanvasRenderingContext2D) {
  pen.beginPath();
  pen.moveTo(196, 448);
  pen.lineTo(196, 368);
  pen.quadraticCurveTo(210, 318, 258, 296);
  pen.quadraticCurveTo(312, 278, 368, 298);
  pen.quadraticCurveTo(404, 318, 408, 368);
  pen.lineTo(408, 448);
  pen.closePath();
  pen.fill();
}

function isFlame(red: number, green: number, blue: number) {
  return red > 168 && green > 58 && blue < 125 && red > blue + 36 && red + 8 > green;
}

export function CabinFire({ motion, plateSrc }: { motion: LifeMotion; plateSrc: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;

    const ash = document.createElement("canvas");
    ash.width = BOX_W;
    ash.height = BOX_H;
    const flame = document.createElement("canvas");
    flame.width = BOX_W;
    flame.height = BOX_H;
    const ashPen = ash.getContext("2d");
    const flamePen = flame.getContext("2d");
    if (!ashPen || !flamePen) return;

    let source: Uint8ClampedArray | null = null;
    let mask = new Uint8Array(BOX_W * BOX_H);
    const frame = flamePen.createImageData(BOX_W, BOX_H);
    let stopped = false;
    let frames = 0;
    let last = performance.now();
    const embers: Ember[] = Array.from({ length: 14 }, () => spawnEmber(true));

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
      const plate = document.createElement("canvas");
      plate.width = IMAGE_W;
      plate.height = IMAGE_H;
      const platePen = plate.getContext("2d", { willReadFrequently: true });
      const archPen = document.createElement("canvas");
      archPen.width = IMAGE_W;
      archPen.height = IMAGE_H;
      const archCtx = archPen.getContext("2d", { willReadFrequently: true });
      if (!platePen || !archCtx) return;
      platePen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
      fillArch(archCtx);
      const platePixels = platePen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
      const archPixels = archCtx.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
      const next = new Uint8Array(BOX_W * BOX_H);
      const soot = ashPen.createImageData(BOX_W, BOX_H);
      for (let y = 0; y < BOX_H; y += 1) {
        for (let x = 0; x < BOX_W; x += 1) {
          const gx = X0 + x;
          const gy = Y0 + y;
          const plateIndex = (gy * IMAGE_W + gx) * 4;
          if (!archPixels[plateIndex + 3]) continue;
          const red = platePixels[plateIndex];
          const green = platePixels[plateIndex + 1];
          const blue = platePixels[plateIndex + 2];
          if (!isFlame(red, green, blue)) continue;
          const index = y * BOX_W + x;
          next[index] = 1;
          const sootIndex = index * 4;
          soot.data[sootIndex] = Math.round(34 + red * 0.08);
          soot.data[sootIndex + 1] = Math.round(14 + green * 0.05);
          soot.data[sootIndex + 2] = Math.round(5 + blue * 0.04);
          soot.data[sootIndex + 3] = 255;
        }
      }
      source = platePixels;
      mask = next;
      ashPen.putImageData(soot, 0, 0);
    }).catch(() => {
      source = null;
    });

    const tick = (now: number) => {
      if (stopped) return;
      const mode = motionRef.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const placed = coverOf(canvas);
      view.setTransform(placed.dpr, 0, 0, placed.dpr, 0, 0);
      view.clearRect(0, 0, placed.boxW, placed.boxH);
      frames += mode === "off" ? 0 : 1;
      canvas.dataset.lifeFrames = String(frames);
      if (mode !== "off" && source) {
        const calm = mode === "reduced" ? 0.4 : 1;
        const seconds = now / 1000 * (mode === "reduced" ? 0.45 : 1);
        paintFlames(frame, source, mask, seconds, calm);
        flamePen.putImageData(frame, 0, 0);
        stepEmbers(embers, dt * calm);
        view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);
        view.drawImage(ash, X0, Y0);
        view.drawImage(flame, X0, Y0);
        drawEmbers(view, embers, seconds);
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

function paintFlames(frame: ImageData, source: Uint8ClampedArray, mask: Uint8Array, time: number, calm: number) {
  const data = frame.data;
  data.fill(0);
  const breath = 0.9 + 0.1 * Math.sin(time * 2.4);
  for (let y = 0; y < BOX_H; y += 1) {
    const gy = Y0 + y;
    const up = (BOX_H - y) / BOX_H;
    const sway = (Math.sin(time * 1.7 + gy * 0.05) * (1.1 + up * 5.2) + Math.sin(time * 4.3 + gy * 0.12) * (0.35 + up * 1.6)) * calm;
    for (let x = 0; x < BOX_W; x += 1) {
      const tongue = 0.55 + 0.45 * Math.sin(time * 1.25 + x * 0.085);
      const rise = up * up * (5 + 13 * tongue) * calm;
      const sampleX = x - sway;
      const sampleY = y + rise;
      const x0 = Math.floor(sampleX);
      const y0 = Math.floor(sampleY);
      const x1 = x0 + 1;
      const y1 = y0 + 1;
      if (x0 < 0 || y0 < 0 || x1 >= BOX_W || y1 >= BOX_H) continue;
      const blend = sampleFlame(source, mask, x0, y0, x1, y1, sampleX - x0, sampleY - y0);
      if (!blend) continue;
      const fade = up > 0.84 ? Math.max(0, (1 - up) / 0.16) : 1;
      const flicker = breath * (0.92 + 0.1 * Math.sin(time * 7.5 + x * 0.22 + y * 0.08));
      const index = (y * BOX_W + x) * 4;
      data[index] = Math.min(255, blend[0] * flicker);
      data[index + 1] = Math.min(255, blend[1] * flicker);
      data[index + 2] = Math.min(255, blend[2] * flicker * 0.92);
      data[index + 3] = Math.round(255 * fade);
    }
  }
}

function sampleFlame(
  source: Uint8ClampedArray,
  mask: Uint8Array,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tx: number,
  ty: number,
) {
  const corners = [
    [x0, y0, (1 - tx) * (1 - ty)],
    [x1, y0, tx * (1 - ty)],
    [x0, y1, (1 - tx) * ty],
    [x1, y1, tx * ty],
  ] as const;
  let red = 0;
  let green = 0;
  let blue = 0;
  let weight = 0;
  for (const [x, y, share] of corners) {
    if (!mask[y * BOX_W + x]) continue;
    const plateIndex = ((Y0 + y) * IMAGE_W + (X0 + x)) * 4;
    red += source[plateIndex] * share;
    green += source[plateIndex + 1] * share;
    blue += source[plateIndex + 2] * share;
    weight += share;
  }
  if (weight < 0.2) return null;
  return [red / weight, green / weight, blue / weight];
}

function spawnEmber(anywhere: boolean): Ember {
  return {
    x: 210 + Math.random() * 180,
    y: anywhere ? 320 + Math.random() * 120 : 430 + Math.random() * 12,
    speed: 10 + Math.random() * 16,
    sway: 4 + Math.random() * 8,
    phase: Math.random() * Math.PI * 2,
    size: 0.45 + Math.random() * 0.7,
  };
}

function stepEmbers(embers: Ember[], dt: number) {
  for (const ember of embers) {
    ember.y -= ember.speed * dt;
    ember.x += Math.sin(ember.phase + ember.y * 0.05) * ember.sway * dt;
    if (ember.y < 300 || ember.x < 200 || ember.x > 404) Object.assign(ember, spawnEmber(false));
  }
}

function drawEmbers(pen: CanvasRenderingContext2D, embers: Ember[], time: number) {
  for (const ember of embers) {
    const life = Math.max(0, Math.min(1, (ember.y - 300) / 130));
    pen.fillStyle = `rgba(255, ${Math.round(150 + 40 * Math.sin(time + ember.phase))}, 60, ${0.35 * life})`;
    pen.beginPath();
    pen.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
    pen.fill();
  }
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
