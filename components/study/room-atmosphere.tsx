"use client";

import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { drawGlassDrop } from "@/components/study/glass-drop";
import { atmosphereFor, lightFor, type Opening, type SkyWeather, type TimeOfDay } from "@/lib/atmosphere";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;

export function AtmosphereTint({ roomId, time, plateSrc }: { roomId: string; time: TimeOfDay | null; plateSrc: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;
    const spec = atmosphereFor(roomId);
    const light = lightFor(roomId, time);
    let shade: HTMLCanvasElement | null = null;
    let stopped = false;

    const draw = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      const placed = coverOf(canvas);
      view.setTransform(placed.dpr, 0, 0, placed.dpr, 0, 0);
      view.clearRect(0, 0, placed.boxW, placed.boxH);
      view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);
      if (shade) view.drawImage(shade, 0, 0);
      canvas.dataset.time = light.active;
      canvas.dataset.shade = shade ? "1" : "0";
    };

    if (light.exteriorShade != null) {
      const image = new Image();
      image.src = plateSrc;
      void image.decode().then(() => {
        if (stopped) return;
        shade = buildNightExterior(image, roomId, spec.openings, light.exteriorShade ?? 0.46);
        draw();
      }).catch(() => {
        canvas.dataset.shade = "0";
      });
    }

    draw();
    const observer = new ResizeObserver(draw);
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    return () => {
      stopped = true;
      observer.disconnect();
    };
  }, [plateSrc, roomId, time]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1]" aria-hidden data-atmosphere="tint" />;
}

export function ExteriorWeather({
  roomId,
  weather,
  motion,
  time,
  plateSrc,
}: {
  roomId: string;
  weather: SkyWeather;
  motion: LifeMotion;
  time: TimeOfDay;
  plateSrc: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const weatherRef = useRef(weather);
  const motionRef = useRef(motion);
  const timeRef = useRef(time);
  weatherRef.current = weather;
  motionRef.current = motion;
  timeRef.current = time;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const spec = atmosphereFor(roomId);
    if (roomId === "rainy-bedroom") return;
    const view = canvas.getContext("2d");
    if (!view) return;

    const drops = spec.precip === "rain" ? seedRain(spec.openings, spec.gain) : [];
    const beads = spec.precip === "rain" ? seedBeads(spec.openings) : [];
    const flakes = spec.precip === "snow" ? seedSnow(spec.openings) : [];
    const clouds = spec.precip === "cloud" ? seedClouds(spec.openings) : [];
    const motes = seedMotes(spec.openings, spec.drift);
    const stars = spec.precip === "cloud" ? seedStars(spec.openings) : [];
    let exterior: HTMLCanvasElement | null = null;
    let stopped = false;
    let last = performance.now();
    let frames = 0;
    let handle = 0;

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
      exterior = buildExteriorMask(image, roomId, spec.openings);
    }).catch(() => {
      exterior = null;
    });

    const tick = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const mode = motionRef.current;
      const sky = weatherRef.current;
      const pace = mode === "off" ? 0 : mode === "reduced" ? 0.45 : 1;
      const amount = sky === "clear" ? 0 : sky === "heavy" ? 1 : 0.42;
      frames += pace > 0 ? 1 : 0;
      canvas.dataset.lifeFrames = String(frames);
      canvas.dataset.weather = sky;
      canvas.dataset.precip = spec.precip;

      const placed = coverOf(canvas);
      view.setTransform(placed.dpr, 0, 0, placed.dpr, 0, 0);
      view.clearRect(0, 0, placed.boxW, placed.boxH);
      view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);

      view.save();
      clipOpenings(view, spec.openings);
      if (exterior && pace > 0 && amount > 0 && spec.precip === "rain") {
        drawRain(view, drops, dt * pace, amount, spec.gain, timeRef.current);
        drawBeads(view, beads, dt * pace, amount);
      }
      if (exterior && pace > 0 && amount > 0 && spec.precip === "snow") drawSnow(view, flakes, dt * pace, amount);
      if (exterior && pace > 0 && spec.precip === "cloud") drawClouds(view, clouds, now / 1000, amount, pace, timeRef.current);
      if (exterior && pace > 0 && stars.length > 0) drawStars(view, stars, now / 1000, sky);
      if (exterior && pace > 0 && motes.length > 0) drawMotes(view, motes, dt * pace, spec.drift, sky);
      view.restore();
      if (exterior) {
        view.globalCompositeOperation = "destination-in";
        view.drawImage(exterior, 0, 0);
        view.globalCompositeOperation = "source-over";
      }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [plateSrc, roomId]);

  if (roomId === "rainy-bedroom") return null;
  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1]" aria-hidden data-atmosphere="weather" />;
}

export function HotDrinkSteam({ roomId, motion }: { roomId: string; motion: LifeMotion }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;
  const points = atmosphereFor(roomId).steam;
  if (roomId === "rainy-bedroom" || points.length === 0) return null;

  return <SteamCanvas roomId={roomId} motionRef={motionRef} canvasRef={canvasRef} />;
}

function SteamCanvas({
  roomId,
  motionRef,
  canvasRef,
}: {
  roomId: string;
  motionRef: MutableRefObject<LifeMotion>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;
    const points = atmosphereFor(roomId).steam;
    const wisps = points.flatMap((point) => [0, 1 / 3, 2 / 3].map((offset, index) => makeWisp(point, offset, index)));
    let stopped = false;
    let last = performance.now();
    let elapsed = 0;
    let frames = 0;
    let handle = 0;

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

    const tick = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pace = motionRef.current === "reduced" ? 0.45 : 1;
      elapsed += dt * pace;
      frames += 1;
      canvas.dataset.lifeFrames = String(frames);
      const boxW = Math.max(1, canvas.clientWidth);
      const boxH = Math.max(1, canvas.clientHeight);
      const dpr = canvas.width / boxW;
      const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
      const offsetX = boxW * 0.5 - IMAGE_W * scale * 0.5;
      const offsetY = boxH * 0.6 - IMAGE_H * scale * 0.6;
      view.setTransform(dpr, 0, 0, dpr, 0, 0);
      view.clearRect(0, 0, boxW, boxH);
      view.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
      for (const wisp of wisps) drawWisp(view, wisp, elapsed);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [canvasRef, motionRef, roomId]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[2]" aria-hidden data-atmosphere="steam" />;
}

function coverOf(canvas: HTMLCanvasElement) {
  const boxW = Math.max(1, canvas.clientWidth);
  const boxH = Math.max(1, canvas.clientHeight);
  const dpr = canvas.width / boxW;
  const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
  const offsetX = boxW * 0.5 - IMAGE_W * scale * 0.5;
  const offsetY = boxH * 0.6 - IMAGE_H * scale * 0.6;
  return { boxW, boxH, dpr, scale, offsetX, offsetY };
}

/** Glass, sky, and the view outside. Lamps, curtains, frames, and the telescope stay out. */
function keepOutdoor(roomId: string, red: number, green: number, blue: number) {
  if (roomId === "snowy-cabin") return true;
  if (red > 200 && green > 125 && blue < 105) return false;
  if (roomId === "midnight-observatory") {
    const max = Math.max(red, green, blue);
    if (max > 155 && (blue > 80 || green > 120)) return true;
    if (blue > red + 4 && blue > 30) return true;
    if (red > 42 && green > 26 && red > blue + 2 && max < 175) return false;
    return true;
  }
  if (roomId === "autumn-library") {
    if (red > 150 && green > 80 && blue < 90) return false;
    return Math.max(red, green, blue) > 78;
  }
  if (roomId === "night-cafe" && green > red + 16 && green > 48 && blue < 115 && red < 130) return false;
  if (roomId === "midnight-library") {
    if (Math.max(red, green, blue) < 26) return false;
    if (red > blue + 28 && red > 50 && blue < 80) return false;
  }
  if (roomId === "forest-cottage") {
    if (red > 168 && green > 148 && blue > 125) return false;
    if (red > 185 && green > 110 && blue < 95) return false;
    return green > 12 && blue > 8 && red < 165 && green + 10 >= red;
  }
  const max = Math.max(red, green, blue);
  if (max < 155 && red > blue + 24 && red > 58 && blue < 90 && green < red + 6 && green > 28) return false;
  return true;
}

function buildExteriorMask(image: HTMLImageElement, roomId: string, openings: Opening[]) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const source = context.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  const masked = context.createImageData(IMAGE_W, IMAGE_H);
  for (const opening of openings) {
    const box = openingBounds(opening);
    const x0 = Math.max(0, Math.floor(box.x0));
    const y0 = Math.max(0, Math.floor(box.y0));
    const x1 = Math.min(IMAGE_W, Math.ceil(box.x1));
    const y1 = Math.min(IMAGE_H, Math.ceil(box.y1));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if (!pointInOpening(opening, x, y)) continue;
        const offset = (y * IMAGE_W + x) * 4;
        if (!keepOutdoor(roomId, source[offset], source[offset + 1], source[offset + 2])) continue;
        masked.data[offset] = 255;
        masked.data[offset + 1] = 255;
        masked.data[offset + 2] = 255;
        masked.data[offset + 3] = 255;
      }
    }
  }
  context.putImageData(masked, 0, 0);
  if (roomId === "forest-cottage") fillForestGaps(context, source);
  erodeExterior(context);
  return canvas;
}

/** Join the cottage view so a tree trunk does not leave a bright hole in the night grade. */
function fillForestGaps(context: CanvasRenderingContext2D, source: Uint8ClampedArray) {
  for (let pass = 0; pass < 3; pass += 1) {
    const frame = context.getImageData(0, 0, IMAGE_W, IMAGE_H);
    const pixels = frame.data;
    const next = new Uint8ClampedArray(pixels);
    for (let y = 1; y < IMAGE_H - 1; y += 1) {
      for (let x = 1; x < IMAGE_W - 1; x += 1) {
        const offset = (y * IMAGE_W + x) * 4;
        if (pixels[offset + 3]) continue;
        const red = source[offset];
        const green = source[offset + 1];
        const blue = source[offset + 2];
        if (red > 168 && green > 148 && blue > 125) continue;
        if (red > 185 && green > 110 && blue < 95) continue;
        const around = pixels[offset - 4 + 3] || pixels[offset + 4 + 3] || pixels[offset - IMAGE_W * 4 + 3] || pixels[offset + IMAGE_W * 4 + 3];
        if (!around) continue;
        next[offset] = 255;
        next[offset + 1] = 255;
        next[offset + 2] = 255;
        next[offset + 3] = 255;
      }
    }
    frame.data.set(next);
    context.putImageData(frame, 0, 0);
  }
}

function buildNightExterior(image: HTMLImageElement, roomId: string, openings: Opening[], shade: number) {
  const mask = buildExteriorMask(image, roomId, openings);
  if (!mask) return null;
  const buffer = document.createElement("canvas");
  buffer.width = IMAGE_W;
  buffer.height = IMAGE_H;
  const pen = buffer.getContext("2d", { willReadFrequently: true });
  const maskPen = mask.getContext("2d", { willReadFrequently: true });
  if (!pen || !maskPen) return null;
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const frame = pen.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const gate = maskPen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  const pixels = frame.data;
  for (let index = 0; index < pixels.length; index += 4) {
    if (!gate[index + 3]) {
      pixels[index + 3] = 0;
      continue;
    }
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    if (red > 170 && green > 155 && blue < 120) continue;
    pixels[index] = Math.round(red * shade);
    pixels[index + 1] = Math.round(green * (shade + 0.04));
    pixels[index + 2] = Math.round(blue * (shade + 0.1));
    pixels[index + 3] = 255;
  }
  pen.putImageData(frame, 0, 0);
  return buffer;
}

/** Pull the weather mask off mullions, sills, and leaves so a streak cannot sit inside. */
function erodeExterior(context: CanvasRenderingContext2D) {
  const frame = context.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const source = frame.data;
  const next = new Uint8ClampedArray(source);
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 1; x < IMAGE_W - 1; x += 1) {
      const offset = (y * IMAGE_W + x) * 4 + 3;
      if (!source[offset]) continue;
      if (!source[offset - 4] || !source[offset + 4] || !source[offset - IMAGE_W * 4] || !source[offset + IMAGE_W * 4]) {
        next[offset] = 0;
      }
    }
  }
  frame.data.set(next);
  context.putImageData(frame, 0, 0);
}

function clipOpenings(pen: CanvasRenderingContext2D, openings: Opening[]) {
  pen.beginPath();
  for (const opening of openings) {
    if (opening.shape === "ellipse") {
      pen.ellipse(opening.cx, opening.cy, opening.rx, opening.ry, 0, 0, Math.PI * 2);
      continue;
    }
    if (opening.shape === "arch") {
      const width = opening.x1 - opening.x0;
      const arch = width * 0.62;
      pen.moveTo(opening.x0, opening.y1);
      pen.lineTo(opening.x0, opening.y0 + arch);
      pen.quadraticCurveTo(opening.x0, opening.y0, opening.x0 + width / 2, opening.y0);
      pen.quadraticCurveTo(opening.x1, opening.y0, opening.x1, opening.y0 + arch);
      pen.lineTo(opening.x1, opening.y1);
      pen.closePath();
      continue;
    }
    pen.rect(opening.x0, opening.y0, opening.x1 - opening.x0, opening.y1 - opening.y0);
  }
  pen.clip();
}

type RainDrop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  depthAlpha: number;
  home: Opening;
  heavy: boolean;
};
type GlassBead = { x: number; y: number; speed: number; size: number; home: Opening };
type Flake = { x: number; y: number; speed: number; drift: number; size: number; layer: 0 | 1 | 2; home: Opening };
type Mote = { x: number; y: number; speed: number; sway: number; phase: number; home: Opening };
type Star = { x: number; y: number; phase: number; size: number };

function openingBounds(opening: Opening) {
  if (opening.shape === "ellipse") {
    return { x0: opening.cx - opening.rx, y0: opening.cy - opening.ry, x1: opening.cx + opening.rx, y1: opening.cy + opening.ry };
  }
  return opening;
}

function pointInOpening(opening: Opening, x: number, y: number) {
  if (opening.shape !== "ellipse") return true;
  const dx = (x - opening.cx) / opening.rx;
  const dy = (y - opening.cy) / opening.ry;
  return dx * dx + dy * dy <= 1;
}

function seedRain(openings: Opening[], gain: number): RainDrop[] {
  const drops: RainDrop[] = [];
  const density = Math.min(gain, 1.25);
  for (const opening of openings) {
    const box = openingBounds(opening);
    const area = Math.max(1, (box.x1 - box.x0) * (box.y1 - box.y0));
    const lightCount = Math.round(Math.max(16, area / 2200) * density);
    const spawn = (heavy: boolean) => {
      const roll = Math.random();
      const far = roll < 0.62;
      const mid = roll < 0.88;
      const inset = 3;
      drops.push({
        x: box.x0 + inset + Math.random() * Math.max(4, box.x1 - box.x0 - inset * 2),
        y: box.y0 + Math.random() * (box.y1 - box.y0),
        speed: heavy
          ? far
            ? 280 + Math.random() * 130
            : mid
              ? 220 + Math.random() * 80
              : 170 + Math.random() * 50
          : 130 + Math.random() * 90,
        length: heavy
          ? far
            ? 22 + Math.random() * 14
            : mid
              ? 36 + Math.random() * 14
              : 52 + Math.random() * 18
          : 20 + Math.random() * 16,
        width: heavy ? (far ? 0.75 : mid ? 0.95 : 1.2) : 0.85,
        depthAlpha: heavy ? (far ? 0.42 : mid ? 0.62 : 0.82) : 0,
        home: opening,
        heavy,
      });
    };
    for (let i = 0; i < lightCount; i += 1) spawn(false);
    for (let i = 0; i < Math.round(lightCount * 3.2); i += 1) spawn(true);
  }
  return drops;
}

function seedBeads(openings: Opening[]): GlassBead[] {
  const beads: GlassBead[] = [];
  for (const opening of openings) {
    const box = openingBounds(opening);
    const count = Math.max(8, Math.round(((box.x1 - box.x0) * (box.y1 - box.y0)) / 7000));
    for (let i = 0; i < count; i += 1) {
      beads.push({
        x: box.x0 + Math.random() * (box.x1 - box.x0),
        y: box.y0 + Math.random() * (box.y1 - box.y0),
        speed: 18 + Math.random() * 26,
        size: 1.35 + Math.random() * 1.7,
        home: opening,
      });
    }
  }
  return beads;
}

function drawBeads(pen: CanvasRenderingContext2D, beads: GlassBead[], dt: number, amount: number) {
  const heavy = amount > 0.7;
  for (const bead of beads) {
    if (!heavy && bead.size < 1.5 && (bead.x * 4) % 1 > 0.55) continue;
    // Heavy rain keeps only a few larger beads on the glass. The rest is falling water.
    if (heavy && bead.size < 2.15) continue;
    const box = openingBounds(bead.home);
    bead.y += bead.speed * dt * (heavy ? 0.9 : 1);
    bead.x += Math.sin(bead.y * 0.05 + bead.size) * (heavy ? 4 : 10) * dt;
    if (bead.y > box.y1 || bead.x < box.x0 || bead.x > box.x1) {
      bead.y = box.y0 - Math.random() * 16;
      bead.x = box.x0 + Math.random() * (box.x1 - box.x0);
    }
    const sway = Math.sin(bead.y * 0.045 + bead.size * 4);
    const tail = bead.size * (heavy ? 2.1 : 2.4);
    drawGlassDrop(pen, bead.x, bead.y, bead.size * (heavy ? 0.5 : 0.7), tail, heavy ? 0.32 : 0.4, -sway * bead.size * 0.15);
  }
}

function rainInk(time: TimeOfDay, alpha: number) {
  if (time === "day") return { core: [14, 22, 34], edge: [8, 14, 22], alpha: Math.min(0.95, alpha + 0.12) };
  if (time === "sunset") return { core: [52, 46, 58], edge: [36, 32, 42], alpha: Math.min(0.84, alpha) };
  return { core: [232, 240, 248], edge: [186, 204, 220], alpha: Math.min(0.9, alpha) };
}

function drawRain(pen: CanvasRenderingContext2D, drops: RainDrop[], dt: number, amount: number, gain: number, time: TimeOfDay) {
  const heavy = amount > 0.7;
  const pace = heavy ? 1.72 : 0.92;
  const slant = heavy ? 0.055 : 0.035;
  for (const drop of drops) {
    if (drop.heavy && !heavy) continue;
    const box = openingBounds(drop.home);
    drop.y += drop.speed * dt * pace;
    drop.x += drop.speed * dt * pace * slant;
    drop.x = Math.min(box.x1 - 2, Math.max(box.x0 + 2, drop.x));
    if (drop.y - drop.length > box.y1) {
      drop.y = box.y0 - Math.random() * 36;
      drop.x = box.x0 + 3 + Math.random() * Math.max(4, box.x1 - box.x0 - 6);
    }
    const brightGlass = time !== "night" && gain >= 1.4;
    const alpha = Math.min(0.94, (drop.heavy ? drop.depthAlpha : brightGlass ? 0.72 : 0.55) * Math.min(gain, 1.45));
    const ink = rainInk(time, alpha);
    const y1 = drop.y - drop.length;
    const lean = slant + Math.sin(drop.x * 0.11) * 0.012;
    const x2 = drop.x + drop.length * lean;
    const shade = pen.createLinearGradient(drop.x, y1, x2, drop.y);
    const [cr, cg, cb] = ink.core;
    const [er, eg, eb] = ink.edge;
    shade.addColorStop(0, `rgba(${er}, ${eg}, ${eb}, 0)`);
    shade.addColorStop(0.18, `rgba(${cr}, ${cg}, ${cb}, ${ink.alpha * 0.55})`);
    shade.addColorStop(0.72, `rgba(${cr}, ${cg}, ${cb}, ${ink.alpha})`);
    shade.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, ${ink.alpha * 0.35})`);
    pen.strokeStyle = shade;
    pen.lineCap = "round";
    const brightGlassWidth = time !== "night" && gain >= 1.4;
    pen.lineWidth = time === "night" ? (drop.heavy ? drop.width : 1.05) : brightGlassWidth ? (drop.heavy ? 2.05 : 1.7) : drop.heavy ? 1.5 : 1.28;
    pen.beginPath();
    pen.moveTo(drop.x, y1);
    pen.lineTo(x2, drop.y);
    pen.stroke();
  }
}

function seedSnow(openings: Opening[]): Flake[] {
  const flakes: Flake[] = [];
  for (const opening of openings) {
    const box = openingBounds(opening);
    const spawn = (layer: 0 | 1 | 2, count: number) => {
      for (let i = 0; i < count; i += 1) {
        flakes.push({
          x: box.x0 + Math.random() * (box.x1 - box.x0),
          y: box.y0 + Math.random() * (box.y1 - box.y0),
          speed: layer === 0 ? 14 + Math.random() * 10 : layer === 1 ? 26 + Math.random() * 12 : 40 + Math.random() * 16,
          drift: Math.random() * Math.PI * 2,
          size: layer === 0 ? 0.7 + Math.random() * 0.35 : layer === 1 ? 1.15 + Math.random() * 0.4 : 1.7 + Math.random() * 0.55,
          layer,
          home: opening,
        });
      }
    };
    spawn(0, 12);
    spawn(1, 10);
    spawn(2, 8);
  }
  return flakes;
}

function drawSnow(pen: CanvasRenderingContext2D, flakes: Flake[], dt: number, amount: number) {
  const heavy = amount > 0.7;
  for (const flake of flakes) {
    if (!heavy && flake.layer === 2) continue;
    if (!heavy && flake.layer === 1 && flake.drift > 4) continue;
    const box = openingBounds(flake.home);
    flake.y += flake.speed * dt * (heavy ? 1.15 : 0.8);
    flake.x += Math.sin(flake.drift + flake.y * 0.018) * (heavy ? 12 : 7) * dt;
    if (flake.x < box.x0 + 2) flake.x = box.x1 - 4;
    if (flake.x > box.x1 - 2) flake.x = box.x0 + 4;
    if (flake.y > box.y1) {
      flake.y = box.y0 - 6;
      flake.x = box.x0 + 3 + Math.random() * Math.max(4, box.x1 - box.x0 - 6);
    }
    const alpha = flake.layer === 0 ? 0.42 : flake.layer === 1 ? 0.68 : 0.86;
    pen.fillStyle = `rgba(236, 242, 248, ${alpha})`;
    pen.beginPath();
    pen.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2);
    pen.fill();
    if (flake.layer > 0) {
      pen.fillStyle = `rgba(255, 255, 255, ${alpha * 0.45})`;
      pen.beginPath();
      pen.arc(flake.x - flake.size * 0.2, flake.y - flake.size * 0.2, flake.size * 0.45, 0, Math.PI * 2);
      pen.fill();
    }
  }
}

type CloudPuff = { x: number; y: number; scale: number; speed: number; near: boolean; home: Opening };

function seedClouds(openings: Opening[]): CloudPuff[] {
  const puffs: CloudPuff[] = [];
  for (const opening of openings) {
    const box = openingBounds(opening);
    const height = box.y1 - box.y0;
    for (let i = 0; i < 7; i += 1) {
      puffs.push({
        x: box.x0 + (i + 0.4) * ((box.x1 - box.x0) / 7),
        y: box.y0 + height * (0.12 + (i % 3) * 0.14),
        scale: 0.85 + (i % 4) * 0.18,
        speed: 7 + (i % 3) * 3,
        near: i > 2,
        home: opening,
      });
    }
  }
  return puffs;
}

function drawClouds(pen: CanvasRenderingContext2D, puffs: CloudPuff[], time: number, amount: number, pace: number, timeOfDay: TimeOfDay) {
  if (amount <= 0) return;
  const heavy = amount > 0.7;
  const rgb = timeOfDay === "day" ? [255, 255, 255] : timeOfDay === "sunset" ? [236, 188, 160] : [206, 216, 230];
  for (const puff of puffs) {
    if (!heavy && puff.near) continue;
    const box = openingBounds(puff.home);
    const width = box.x1 - box.x0;
    const travel = puff.x + time * puff.speed * pace;
    const x = box.x0 + (((travel - box.x0) % width) + width) % width;
    const y = puff.y + Math.sin(time * 0.12 + puff.x * 0.01) * 4;
    const scale = puff.scale * (heavy ? 1.35 : 0.82);
    const alpha = timeOfDay === "day" ? (heavy ? 0.88 : 0.78) : heavy ? 0.72 : 0.62;
    const lobes = [
      [0, 0, 1],
      [-0.62, 0.18, 0.68],
      [0.58, 0.14, 0.64],
    ] as const;
    for (const [ox, oy, size] of lobes) {
      const cx = x + ox * 78 * scale;
      const cy = y + oy * 26 * scale;
      const radius = 58 * scale * size;
      const haze = pen.createRadialGradient(cx, cy - radius * 0.15, radius * 0.08, cx, cy, radius);
      haze.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`);
      haze.addColorStop(0.45, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha * 0.45})`);
      haze.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
      pen.fillStyle = haze;
      pen.beginPath();
      pen.arc(cx, cy, radius, 0, Math.PI * 2);
      pen.fill();
    }
  }
}

function seedStars(openings: Opening[]): Star[] {
  const stars: Star[] = [];
  for (const opening of openings) {
    if (opening.shape !== "ellipse") continue;
    for (let i = 0; i < 28; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 0.85;
      stars.push({
        x: opening.cx + Math.cos(angle) * opening.rx * radius,
        y: opening.cy + Math.sin(angle) * opening.ry * radius,
        phase: Math.random() * Math.PI * 2,
        size: 0.5 + Math.random() * 0.8,
      });
    }
  }
  return stars;
}

function drawStars(pen: CanvasRenderingContext2D, stars: Star[], time: number, sky: SkyWeather) {
  const dim = sky === "heavy" ? 0.15 : sky === "light" ? 0.45 : 1;
  for (const star of stars) {
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 1.4 + star.phase));
    pen.fillStyle = `rgba(236, 242, 255, ${0.55 * twinkle * dim})`;
    pen.beginPath();
    pen.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    pen.fill();
  }
}

function seedMotes(openings: Opening[], drift: RoomDrift): Mote[] {
  if (drift === "none") return [];
  const motes: Mote[] = [];
  for (const opening of openings) {
    const box = openingBounds(opening);
    const count = drift === "fireflies" ? 8 : 7;
    for (let i = 0; i < count; i += 1) {
      motes.push({
        x: box.x0 + Math.random() * (box.x1 - box.x0),
        y: box.y0 + Math.random() * (box.y1 - box.y0),
        speed: drift === "fireflies" ? 6 + Math.random() * 8 : 16 + Math.random() * 18,
        sway: Math.random() * Math.PI * 2,
        phase: Math.random() * Math.PI * 2,
        home: opening,
      });
    }
  }
  return motes;
}

type RoomDrift = "none" | "leaves" | "fireflies";

function drawMotes(pen: CanvasRenderingContext2D, motes: Mote[], dt: number, drift: RoomDrift, sky: SkyWeather) {
  const hide = drift === "fireflies" && sky === "heavy";
  for (const mote of motes) {
    if (hide && mote.phase > 2) continue;
    const box = openingBounds(mote.home);
    mote.y += mote.speed * dt;
    mote.x += Math.sin(mote.sway + mote.y * 0.03) * (drift === "leaves" ? 14 : 8) * dt;
    if (mote.y > box.y1) {
      mote.y = box.y0;
      mote.x = box.x0 + Math.random() * (box.x1 - box.x0);
    }
    if (drift === "fireflies") {
      const glow = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(mote.phase + mote.y));
      pen.fillStyle = `rgba(214, 228, 120, ${glow})`;
      pen.beginPath();
      pen.arc(mote.x, mote.y, 1.3, 0, Math.PI * 2);
      pen.fill();
    } else {
      pen.fillStyle = "rgba(176, 72, 32, 0.55)";
      pen.beginPath();
      pen.ellipse(mote.x, mote.y, 3.2, 1.6, mote.sway + mote.y * 0.02, 0, Math.PI * 2);
      pen.fill();
    }
  }
}

type Wisp = { x: number; y: number; rise: number; sway: number; lean: number; width: number; offset: number };

function makeWisp(point: { x: number; y: number }, offset: number, index: number): Wisp {
  return {
    x: point.x + (index - 1) * 4,
    y: point.y,
    rise: 32 + index * 8,
    sway: 4 + index * 1.4,
    lean: index === 0 ? -5 : index === 2 ? 4 : -1,
    width: 1.5 + index * 0.2,
    offset,
  };
}

function drawWisp(pen: CanvasRenderingContext2D, wisp: Wisp, elapsed: number) {
  const head = (elapsed / 12 + wisp.offset) % 1;
  for (let step = 0; step < 8; step += 1) {
    const progress = head - step * 0.042;
    if (progress <= 0.02) continue;
    const lift = progress * progress * (3 - 2 * progress);
    const x = wisp.x + Math.sin(progress * Math.PI * 2) * wisp.sway * lift + wisp.lean * lift;
    const y = wisp.y - wisp.rise * lift;
    const env = Math.sin(Math.PI * Math.min(1, progress));
    const alpha = env * env * 0.22 * (1 - step * 0.1);
    const radius = wisp.width * (0.8 + lift * 2);
    const haze = pen.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, `rgba(236, 228, 216, ${alpha})`);
    haze.addColorStop(1, "rgba(196, 184, 170, 0)");
    pen.fillStyle = haze;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  }
}
