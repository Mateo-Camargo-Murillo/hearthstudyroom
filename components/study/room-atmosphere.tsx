"use client";

import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { drawGlassDrop } from "@/components/study/glass-drop";
import { atmosphereFor, lightFor, type Opening, type SkyWeather, type TimeOfDay } from "@/lib/atmosphere";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;

export function AtmosphereTint({ roomId, time }: { roomId: string; time: TimeOfDay | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;
    const spec = atmosphereFor(roomId);
    const light = lightFor(roomId, time);

    const draw = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      const boxW = rect.width;
      const boxH = rect.height;
      const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
      const offsetX = boxW * 0.5 - IMAGE_W * scale * 0.5;
      const offsetY = boxH * 0.6 - IMAGE_H * scale * 0.6;
      view.setTransform(dpr, 0, 0, dpr, 0, 0);
      view.clearRect(0, 0, boxW, boxH);
      view.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
      if (light.veil) {
        view.fillStyle = light.veil;
        view.fillRect(0, 0, IMAGE_W, IMAGE_H);
      }
      if (light.tint) {
        view.save();
        clipOpenings(view, spec.openings);
        view.fillStyle = light.tint;
        view.fillRect(0, 0, IMAGE_W, IMAGE_H);
        view.restore();
      }
      canvas.dataset.time = light.active;
    };
    draw();
    const observer = new ResizeObserver(draw);
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    return () => observer.disconnect();
  }, [roomId, time]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1]" aria-hidden data-atmosphere="tint" />;
}

export function ExteriorWeather({
  roomId,
  weather,
  motion,
}: {
  roomId: string;
  weather: SkyWeather;
  motion: LifeMotion;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const weatherRef = useRef(weather);
  const motionRef = useRef(motion);
  weatherRef.current = weather;
  motionRef.current = motion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const spec = atmosphereFor(roomId);
    if (roomId === "rainy-bedroom") return;
    const view = canvas.getContext("2d");
    if (!view) return;

    const drops = spec.precip === "rain" ? seedRain(spec.openings, spec.drift === "leaves" ? 0.7 : 1) : [];
    const beads = spec.precip === "rain" ? seedBeads(spec.openings) : [];
    const flakes = spec.precip === "snow" ? seedSnow(spec.openings) : [];
    const motes = seedMotes(spec.openings, spec.drift);
    const stars = spec.precip === "cloud" ? seedStars(spec.openings) : [];
    const maskRain = spec.precip === "rain" || spec.precip === "snow" || spec.drift !== "none";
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

    let maskFailed = false;
    if (maskRain) {
      const image = new Image();
      image.src = `/rooms/${roomId}.jpg`;
      void image.decode().then(() => {
        if (stopped) return;
        exterior = buildExteriorMask(image, roomId, spec.openings);
      }).catch(() => {
        maskFailed = true;
      });
    }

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

      const boxW = Math.max(1, canvas.clientWidth);
      const boxH = Math.max(1, canvas.clientHeight);
      const dpr = canvas.width / boxW;
      const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
      const offsetX = boxW * 0.5 - IMAGE_W * scale * 0.5;
      const offsetY = boxH * 0.6 - IMAGE_H * scale * 0.6;
      view.setTransform(dpr, 0, 0, dpr, 0, 0);
      view.clearRect(0, 0, boxW, boxH);
      view.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);

      view.save();
      clipOpenings(view, spec.openings);
      const outdoorsReady = !maskRain || exterior || maskFailed;
      if (outdoorsReady && pace > 0 && amount > 0 && spec.precip === "rain") {
        drawRain(view, drops, dt * pace, amount);
        drawBeads(view, beads, dt * pace, amount);
      }
      if (outdoorsReady && pace > 0 && amount > 0 && spec.precip === "snow") drawSnow(view, flakes, dt * pace, amount);
      if (pace > 0 && spec.precip === "cloud") drawClouds(view, spec.openings, now / 1000, amount, pace);
      if (pace > 0 && stars.length > 0) drawStars(view, stars, now / 1000, sky);
      if (outdoorsReady && pace > 0 && motes.length > 0) drawMotes(view, motes, dt * pace, spec.drift, sky);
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
  }, [roomId]);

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

function exteriorPixel(roomId: string, red: number, green: number, blue: number) {
  const max = Math.max(red, green, blue);
  if (red > 185 && green > 120 && blue < 110) return false;
  if (roomId === "forest-cottage") {
    if (red > 100 && red > blue + 18 && green > 55) return false;
    return max > 12;
  }
  if (roomId === "night-cafe" || roomId === "midnight-library" || roomId === "snowy-cabin") {
    if (red > blue + 18 && red > 55) return false;
    if (roomId === "night-cafe" && green > red + 14 && green > 32) return false;
    return blue > 16;
  }
  if (roomId === "japanese-garden") {
    if (red > 95 && red > blue + 28 && green > 50) return false;
    return true;
  }
  if (roomId === "autumn-library") return (red + green + blue) / 3 > 130;
  if (roomId === "ocean-view") {
    if (green > red + 18 && green > 70 && blue < 170) return false;
    if (red > blue + 28 && blue < 95 && green < 130) return false;
    return max > 75;
  }
  if (roomId === "paris-apartment") {
    if (max < 75 && red >= blue) return false;
    return true;
  }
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
    if (opening.shape === "ellipse") continue;
    const box = openingBounds(opening);
    const x0 = Math.max(0, Math.floor(box.x0));
    const y0 = Math.max(0, Math.floor(box.y0));
    const x1 = Math.min(IMAGE_W, Math.ceil(box.x1));
    const y1 = Math.min(IMAGE_H, Math.ceil(box.y1));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const offset = (y * IMAGE_W + x) * 4;
        if (!exteriorPixel(roomId, source[offset], source[offset + 1], source[offset + 2])) continue;
        masked.data[offset] = 255;
        masked.data[offset + 1] = 255;
        masked.data[offset + 2] = 255;
        masked.data[offset + 3] = 255;
      }
    }
  }
  context.putImageData(masked, 0, 0);
  erodeExterior(context);
  return canvas;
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
type Flake = { x: number; y: number; speed: number; drift: number; size: number; home: Opening };
type Mote = { x: number; y: number; speed: number; sway: number; phase: number; home: Opening };
type Star = { x: number; y: number; phase: number; size: number };

function openingBounds(opening: Opening) {
  if (opening.shape === "ellipse") {
    return { x0: opening.cx - opening.rx, y0: opening.cy - opening.ry, x1: opening.cx + opening.rx, y1: opening.cy + opening.ry };
  }
  return opening;
}

function seedRain(openings: Opening[], scale: number): RainDrop[] {
  const drops: RainDrop[] = [];
  for (const opening of openings) {
    const box = openingBounds(opening);
    const count = Math.round((18 + ((box.x1 - box.x0) * (box.y1 - box.y0)) / 14000) * scale);
    const spawn = (heavy: boolean) => {
      const roll = Math.random();
      const far = roll < 0.7;
      const mid = roll < 0.92;
      const inset = heavy ? 4 : 0;
      drops.push({
        x: box.x0 + inset + Math.random() * Math.max(4, box.x1 - box.x0 - inset * 2),
        y: box.y0 + Math.random() * (box.y1 - box.y0),
        speed: heavy
          ? far
            ? 260 + Math.random() * 120
            : mid
              ? 200 + Math.random() * 70
              : 155 + Math.random() * 50
          : 120 + Math.random() * 130,
        length: heavy
          ? far
            ? 16 + Math.random() * 10
            : mid
              ? 28 + Math.random() * 12
              : 40 + Math.random() * 16
          : 7 + Math.random() * 10,
        width: heavy ? (far ? 0.7 + Math.random() * 0.18 : mid ? 0.88 + Math.random() * 0.2 : 1.05 + Math.random() * 0.25) : 0.5,
        depthAlpha: heavy ? (far ? 0.18 + Math.random() * 0.08 : mid ? 0.26 + Math.random() * 0.1 : 0.36 + Math.random() * 0.1) : 0,
        home: opening,
        heavy,
      });
    };
    for (let i = 0; i < count; i += 1) spawn(false);
    for (let i = 0; i < Math.round(count * 2.6); i += 1) spawn(true);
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

function drawRain(pen: CanvasRenderingContext2D, drops: RainDrop[], dt: number, amount: number) {
  const heavy = amount > 0.7;
  const pace = heavy ? 1.46 : 0.75 + amount;
  const slant = heavy ? 0.05 : 0.04;
  for (const drop of drops) {
    if (drop.heavy && !heavy) continue;
    if (!heavy && drop.speed > 210 && (drop.x * 10) % 1 > amount + 0.15) continue;
    const box = openingBounds(drop.home);
    drop.y += drop.speed * dt * pace;
    drop.x += drop.speed * dt * pace * (heavy ? 0.016 : slant);
    if (heavy) drop.x = Math.min(box.x1 - 3, Math.max(box.x0 + 3, drop.x));
    if (drop.y - drop.length > box.y1 || drop.x > box.x1) {
      drop.y = box.y0 - Math.random() * 30;
      drop.x = box.x0 + (heavy ? 4 : 0) + Math.random() * Math.max(4, box.x1 - box.x0 - (heavy ? 8 : 0));
    }
    const alpha = drop.heavy ? drop.depthAlpha : (0.18 + amount * 0.22) * (drop.speed > 200 ? 1 : 0.82);
    const y1 = drop.y - drop.length;
    const lean = drop.heavy ? slant + Math.sin(drop.x * 0.13 + drop.length) * 0.028 : 0.08;
    const x2 = drop.x + drop.length * lean;
    const shade = pen.createLinearGradient(drop.x, y1, x2, drop.y);
    if (drop.heavy) {
      shade.addColorStop(0, "rgba(136, 154, 170, 0)");
      shade.addColorStop(0.24, `rgba(148, 166, 182, ${alpha * 0.18})`);
      shade.addColorStop(0.6, `rgba(166, 182, 196, ${alpha * 0.58})`);
      shade.addColorStop(0.88, `rgba(154, 170, 184, ${alpha * 0.22})`);
      shade.addColorStop(1, "rgba(140, 156, 172, 0)");
    } else {
      shade.addColorStop(0, "rgba(170, 186, 204, 0)");
      shade.addColorStop(1, `rgba(186, 200, 214, ${alpha})`);
    }
    pen.strokeStyle = shade;
    pen.lineCap = drop.heavy ? "butt" : "round";
    pen.lineWidth = drop.heavy ? drop.width : 0.5;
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
    for (let i = 0; i < 48; i += 1) {
      flakes.push({
        x: box.x0 + Math.random() * (box.x1 - box.x0),
        y: box.y0 + Math.random() * (box.y1 - box.y0),
        speed: 18 + Math.random() * 28,
        drift: Math.random() * Math.PI * 2,
        size: 0.6 + Math.random() * 1.1,
        home: opening,
      });
    }
  }
  return flakes;
}

function drawSnow(pen: CanvasRenderingContext2D, flakes: Flake[], dt: number, amount: number) {
  for (const flake of flakes) {
    if (amount < 0.7 && flake.size < 0.9) continue;
    const box = openingBounds(flake.home);
    flake.y += flake.speed * dt * (0.7 + amount);
    flake.x += Math.sin(flake.drift + flake.y * 0.02) * 10 * dt;
    if (flake.y > box.y1) {
      flake.y = box.y0 - 4;
      flake.x = box.x0 + Math.random() * (box.x1 - box.x0);
    }
    pen.fillStyle = `rgba(226, 234, 242, ${0.28 + amount * 0.28})`;
    pen.beginPath();
    pen.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2);
    pen.fill();
  }
}

function drawClouds(pen: CanvasRenderingContext2D, openings: Opening[], time: number, amount: number, pace: number) {
  if (amount <= 0) return;
  for (const opening of openings) {
    if (opening.shape !== "ellipse") continue;
    const wobble = Math.sin(time * 0.25 * pace) * 12;
    const haze = pen.createRadialGradient(opening.cx + wobble, opening.cy, 20, opening.cx, opening.cy, opening.rx);
    haze.addColorStop(0, `rgba(176, 186, 204, ${0.08 + amount * 0.22})`);
    haze.addColorStop(1, "rgba(140, 152, 176, 0)");
    pen.fillStyle = haze;
    pen.beginPath();
    pen.ellipse(opening.cx, opening.cy, opening.rx, opening.ry, 0, 0, Math.PI * 2);
    pen.fill();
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
