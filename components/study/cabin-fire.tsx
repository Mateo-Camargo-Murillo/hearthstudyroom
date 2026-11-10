"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const X0 = 190;
const Y0 = 274;
const X1 = 414;
const Y1 = 448;
const BOX_W = X1 - X0;
const BOX_H = Y1 - Y0;

type Ember = { x: number; y: number; speed: number; sway: number; phase: number; size: number };
type FireArt = {
  plate: Uint8ClampedArray;
  mask: Uint8Array;
  brick: HTMLCanvasElement;
};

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

    let art: FireArt | null = null;
    let stopped = false;
    let frames = 0;
    let last = performance.now();
    const embers: Ember[] = Array.from({ length: 7 }, () => spawnEmber(true));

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
      art = buildFireArt(image);
    }).catch(() => {
      art = null;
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
      if (mode !== "off" && art) {
        const calm = mode === "reduced" ? 0.35 : 1;
        const seconds = (now / 1000) * (mode === "reduced" ? 0.45 : 1);
        paintMovingFlame(frame, art, seconds, calm);
        spritePen.putImageData(frame, 0, 0);
        stepEmbers(embers, dt * calm);
        view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);
        view.save();
        traceArch(view);
        view.clip();
        view.drawImage(art.brick, X0, Y0);
        view.filter = "blur(0.7px)";
        view.drawImage(sprite, X0, Y0);
        view.filter = "none";
        drawEmbers(view, embers);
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

function buildFireArt(image: HTMLImageElement): FireArt {
  const plate = document.createElement("canvas");
  plate.width = IMAGE_W;
  plate.height = IMAGE_H;
  const platePen = plate.getContext("2d", { willReadFrequently: true });
  const arch = document.createElement("canvas");
  arch.width = IMAGE_W;
  arch.height = IMAGE_H;
  const archPen = arch.getContext("2d", { willReadFrequently: true });
  if (!platePen || !archPen) return { plate: new Uint8ClampedArray(), mask: new Uint8Array(), brick: plate };
  platePen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  archPen.fillStyle = "#fff";
  traceArch(archPen);
  archPen.fill();
  const platePixels = platePen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  const archPixels = archPen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  const mask = new Uint8Array(BOX_W * BOX_H);
  for (let y = 0; y < BOX_H; y += 1) {
    for (let x = 0; x < BOX_W; x += 1) {
      const plateIndex = ((Y0 + y) * IMAGE_W + (X0 + x)) * 4;
      if (!archPixels[plateIndex + 3]) continue;
      const red = platePixels[plateIndex];
      const green = platePixels[plateIndex + 1];
      const blue = platePixels[plateIndex + 2];
      if (red > 170 && green > 55 && blue < 130 && red > blue + 34) mask[y * BOX_W + x] = 1;
    }
  }
  const brick = document.createElement("canvas");
  brick.width = BOX_W;
  brick.height = BOX_H;
  const brickPen = brick.getContext("2d");
  if (!brickPen) return { plate: platePixels, mask, brick };
  const fill = brickPen.createImageData(BOX_W, BOX_H);
  for (let y = 0; y < BOX_H; y += 1) {
    let left = 0;
    const rights = new Int16Array(BOX_W);
    let right = BOX_W - 1;
    for (let x = BOX_W - 1; x >= 0; x -= 1) {
      if (!mask[y * BOX_W + x]) right = x;
      rights[x] = right;
    }
    for (let x = 0; x < BOX_W; x += 1) {
      const index = y * BOX_W + x;
      if (!mask[index]) {
        left = x;
        continue;
      }
      const from = platePixels[((Y0 + y) * IMAGE_W + (X0 + left)) * 4];
      const toIndex = ((Y0 + y) * IMAGE_W + (X0 + rights[x])) * 4;
      const span = Math.max(1, rights[x] - left);
      const mix = (x - left) / span;
      const offset = index * 4;
      fill.data[offset] = platePixels[((Y0 + y) * IMAGE_W + (X0 + left)) * 4] * (1 - mix) + platePixels[toIndex] * mix;
      fill.data[offset + 1] = platePixels[((Y0 + y) * IMAGE_W + (X0 + left)) * 4 + 1] * (1 - mix) + platePixels[toIndex + 1] * mix;
      fill.data[offset + 2] = platePixels[((Y0 + y) * IMAGE_W + (X0 + left)) * 4 + 2] * (1 - mix) + platePixels[toIndex + 2] * mix;
      fill.data[offset + 3] = 255;
      void from;
    }
  }
  brickPen.putImageData(fill, 0, 0);
  return { plate: platePixels, mask, brick };
}

function paintMovingFlame(frame: ImageData, art: FireArt, time: number, calm: number) {
  const data = frame.data;
  data.fill(0);
  const breath = 0.94 + 0.08 * Math.sin(time * 3.1);
  for (let y = 0; y < BOX_H; y += 1) {
    const up = (BOX_H - y) / BOX_H;
    const sway = (Math.sin(time * 1.45 + y * 0.055) * (1.2 + up * 5.5) + Math.sin(time * 3.6 + y * 0.14) * up * 1.8) * calm;
    for (let x = 0; x < BOX_W; x += 1) {
      const tongue = 0.62 + 0.38 * Math.sin(time * 1.15 + x * 0.09 + y * 0.02);
      const rise = up * up * (3 + 12 * tongue) * calm;
      const sample = sampleFlame(art, x - sway, y + rise);
      if (!sample) continue;
      const fade = up > 0.9 ? Math.max(0, (1 - up) / 0.1) : 1;
      const flicker = breath * (0.96 + 0.06 * Math.sin(time * 8 + x * 0.18 + y * 0.07));
      const index = (y * BOX_W + x) * 4;
      data[index] = Math.min(255, sample[0] * flicker);
      data[index + 1] = Math.min(255, sample[1] * flicker);
      data[index + 2] = Math.min(255, sample[2] * flicker);
      data[index + 3] = Math.round(245 * fade * sample[3]);
    }
  }
}

function sampleFlame(art: FireArt, x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  if (x0 < 1 || y0 < 1 || x1 >= BOX_W - 1 || y1 >= BOX_H - 1) return null;
  const tx = x - x0;
  const ty = y - y0;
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
  for (const [cx, cy, share] of corners) {
    if (!art.mask[cy * BOX_W + cx]) continue;
    const plateIndex = ((Y0 + cy) * IMAGE_W + (X0 + cx)) * 4;
    red += art.plate[plateIndex] * share;
    green += art.plate[plateIndex + 1] * share;
    blue += art.plate[plateIndex + 2] * share;
    weight += share;
  }
  if (weight < 0.35) return null;
  return [red / weight, green / weight, blue / weight, Math.min(1, weight / 0.8)];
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

function spawnEmber(anywhere: boolean): Ember {
  return {
    x: 236 + Math.random() * 140,
    y: anywhere ? 340 + Math.random() * 80 : 420 + Math.random() * 6,
    speed: 14 + Math.random() * 12,
    sway: 3 + Math.random() * 5,
    phase: Math.random() * Math.PI * 2,
    size: 0.4 + Math.random() * 0.35,
  };
}

function stepEmbers(embers: Ember[], dt: number) {
  for (const ember of embers) {
    ember.y -= ember.speed * dt;
    ember.x += Math.sin(ember.phase + ember.y * 0.05) * ember.sway * dt;
    if (ember.y < 320 || ember.x < 214 || ember.x > 390) Object.assign(ember, spawnEmber(false));
  }
}

function drawEmbers(pen: CanvasRenderingContext2D, embers: Ember[]) {
  for (const ember of embers) {
    const life = Math.max(0, Math.min(1, (ember.y - 320) / 100));
    pen.fillStyle = `rgba(255, 168, 54, ${0.55 * life})`;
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
