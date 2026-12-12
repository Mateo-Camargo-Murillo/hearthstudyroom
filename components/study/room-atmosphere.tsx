"use client";

import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { drawGlassDrop } from "@/components/study/glass-drop";
import { createAutumnLife, drawAutumnLife, loadAutumnMask, type AutumnLife } from "@/components/study/autumn-atmosphere";
import { createCottageRain, drawCottageRain, gradeCottageNight, loadCottageMask, type CottageRain } from "@/components/study/cottage-atmosphere";
import { createOceanScene, drawOcean, releaseOcean, type OceanScene } from "@/components/study/ocean-atmosphere";
import { buildParisMasks, createParisLife, drawParisWeather, type ParisLife } from "@/components/study/paris-atmosphere";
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
      void image.decode().then(async () => {
        if (stopped) return;
        shade = roomId === "forest-cottage"
          ? await gradeCottageNight(image, light.exteriorShade ?? 0.32)
          : buildNightExterior(image, roomId, spec.openings, light.exteriorShade ?? 0.46);
        if (stopped) return;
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

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1] h-full w-full" aria-hidden data-atmosphere="tint" />;
}

export function ExteriorWeather({
  roomId,
  weather,
  motion,
  time,
  plateSrc,
  clouds = "clear",
}: {
  roomId: string;
  weather: SkyWeather;
  motion: LifeMotion;
  time: TimeOfDay;
  plateSrc: string;
  clouds?: SkyWeather;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const weatherRef = useRef(weather);
  const motionRef = useRef(motion);
  const timeRef = useRef(time);
  const cloudsRef = useRef(clouds);
  weatherRef.current = weather;
  motionRef.current = motion;
  timeRef.current = time;
  cloudsRef.current = clouds;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const spec = atmosphereFor(roomId);
    if (roomId === "rainy-bedroom") return;
    const view = canvas.getContext("2d");
    if (!view) return;

    const library = roomId === "midnight-library";
    const cafe = roomId === "night-cafe";
    const cabin = roomId === "snowy-cabin";
    const garden = roomId === "japanese-garden";
    const paris = roomId === "paris-apartment";
    const cottage = roomId === "forest-cottage";
    const autumn = roomId === "autumn-library";
    const ocean = roomId === "ocean-view";
    const softRain = library || cafe;
    const drops = spec.precip === "rain" && !softRain && !garden && !paris && !cottage && !autumn && !ocean ? seedRain(spec.openings, spec.gain) : [];
    const beads = spec.precip === "rain" && !softRain && !garden && !paris && !cottage && !autumn && !ocean ? seedBeads(spec.openings) : [];
    const libraryDrops = softRain ? seedLibraryRain(roomId) : [];
    const libraryBeads = softRain ? seedLibraryBeads(roomId) : [];
    const gardenDrops = garden ? seedGardenRain() : [];
    const gardenRipples = garden ? seedGardenRipples() : [];
    const gardenSplashes = garden ? seedGardenSplashes() : [];
    const flakes = spec.precip === "snow" ? seedSnow(spec.openings) : [];
    const motes = seedMotes(spec.openings, spec.drift);
    const stars = spec.precip === "cloud" ? seedStars(spec.openings) : [];
    let exterior: HTMLCanvasElement | null = null;
    let parisLife: ParisLife | null = null;
    let cottageRain: CottageRain | null = null;
    let autumnLife: AutumnLife | null = null;
    let oceanScene: OceanScene | null = null;
    let drift: PaintedDrift | null = null;
    let snowLevel = weatherRef.current === "heavy" ? 1 : weatherRef.current === "light" ? 0.42 : 0;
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

    if (garden) exterior = buildGardenExterior();
    if (paris) {
      // Masks come from the day plate so rain openings stay stable across Day/Sunset/Night.
      void buildParisMasks("/rooms/paris-apartment-day.jpg").then((masks) => {
        if (stopped || !masks) return;
        parisLife = createParisLife(masks);
        canvas.dataset.parisMasks = "1";
      });
    }
    if (cottage) {
      void loadCottageMask().then((mask) => {
        if (stopped || !mask) return;
        cottageRain = createCottageRain(mask);
        exterior = mask.outdoor;
        canvas.dataset.cottageMask = "1";
      });
    }
    if (autumn) {
      void loadAutumnMask().then((mask) => {
        if (stopped || !mask) return;
        autumnLife = createAutumnLife(mask);
        exterior = mask.outdoor;
        canvas.dataset.autumnMask = "1";
      });
    }

    const image = new Image();
    image.src = plateSrc;
    void image.decode().then(async () => {
      if (stopped) return;
      if (ocean) {
        oceanScene = createOceanScene(image);
        if (stopped) {
          releaseOcean(oceanScene);
          oceanScene = null;
          return;
        }
        canvas.dataset.ocean = oceanScene ? "1" : "0";
        return;
      }
      if (!garden && !paris && !cottage && !autumn) {
        exterior = library
          ? await buildLibraryExterior(image)
          : cafe
            ? await buildCafeExterior(image)
            : cabin
              ? await buildCabinExterior(image)
              : buildExteriorMask(image, roomId, spec.openings);
      }
      drift = roomId === "midnight-observatory" ? await buildPaintedDrift(image, spec.openings) : null;
      if (stopped) return;
      canvas.dataset.cloudDrift = drift ? drift.kind : "still";
    }).catch(() => {
      if (!garden && !paris && !cottage && !autumn) exterior = null;
    });

    const tick = (now: number) => {
      if (stopped) return;
      handle = requestAnimationFrame(tick);
      if (document.visibilityState === "hidden") {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const mode = motionRef.current;
      const sky = weatherRef.current;
      const pace = mode === "off" ? 0 : mode === "reduced" ? 0.45 : 1;
      const amount = sky === "clear" ? 0 : sky === "heavy" ? 1 : 0.42;
      frames += pace > 0 ? 1 : 0;
      canvas.dataset.lifeFrames = String(frames);
      canvas.dataset.weather = sky;
      canvas.dataset.clouds = cloudsRef.current;
      canvas.dataset.precip = spec.precip;

      const placed = coverOf(canvas);
      view.setTransform(placed.dpr, 0, 0, placed.dpr, 0, 0);
      view.clearRect(0, 0, placed.boxW, placed.boxH);
      view.setTransform(placed.dpr * placed.scale, 0, 0, placed.dpr * placed.scale, placed.dpr * placed.offsetX, placed.dpr * placed.offsetY);

      view.save();
      if (ocean && oceanScene && pace > 0) {
        drawOcean(view, oceanScene, dt * pace);
        canvas.dataset.oceanClock = oceanScene.clock.toFixed(2);
      }
      if (paris && parisLife && pace > 0) {
        drawParisWeather(view, parisLife, dt * pace, sky, cloudsRef.current, timeRef.current, now / 1000);
      }
      if (cottage && cottageRain && pace > 0 && amount > 0) {
        drawCottageRain(view, cottageRain, dt * pace, amount, timeRef.current, now / 1000);
      }
      if (autumn && autumnLife && pace > 0) {
        drawAutumnLife(view, autumnLife, dt * pace, amount, timeRef.current, now / 1000);
      }
      if (garden && exterior && pace > 0 && amount > 0) {
        view.save();
        clipGarden(view);
        const seconds = now / 1000;
        drawGardenSurface(view, gardenRipples, gardenSplashes, dt * pace, amount, timeRef.current, seconds);
        drawGardenRain(view, gardenDrops, dt * pace, amount, timeRef.current, seconds);
        view.restore();
      }
      clipOpenings(view, spec.openings);
      if (!ocean && !garden && !paris && !cottage && !autumn && exterior && pace > 0 && amount > 0 && spec.precip === "rain") {
        if (softRain) {
          drawLibraryRain(view, libraryDrops, dt * pace, amount, timeRef.current, now / 1000, cafe);
          drawLibraryBeads(view, libraryBeads, dt * pace, amount, cafe);
        } else {
          drawRain(view, drops, dt * pace, amount, spec.gain, timeRef.current);
          drawBeads(view, beads, dt * pace, amount);
        }
      }
      if (exterior && spec.precip === "snow") {
        snowLevel += (amount - snowLevel) * Math.min(1, dt * 2.2);
        if (snowLevel > 0.02 && pace > 0) drawSnow(view, flakes, dt * pace, snowLevel, now / 1000);
      }
      if (exterior && drift) drawPaintedDrift(view, drift, now / 1000, pace, sky);
      if (exterior && pace > 0 && stars.length > 0 && timeRef.current === "night") drawStars(view, stars, now / 1000, sky);
      if (!autumn && exterior && pace > 0 && motes.length > 0) drawMotes(view, motes, dt * pace, spec.drift, sky);
      view.restore();
      if (!ocean && exterior) {
        view.globalCompositeOperation = "destination-in";
        view.drawImage(exterior, 0, 0);
        view.globalCompositeOperation = "source-over";
      }
    };
    handle = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
      releaseOcean(oceanScene);
    };
  }, [plateSrc, roomId]);

  if (roomId === "rainy-bedroom") return null;
  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1] h-full w-full" aria-hidden data-atmosphere="weather" />;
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

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[2] h-full w-full" aria-hidden data-atmosphere="steam" />;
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

/** Glass, sky, and the view outside. Lamps, curtains, frames, and the telescope stay out. */
function keepOutdoor(roomId: string, red: number, green: number, blue: number) {
  if (roomId === "snowy-cabin") return true;
  if (roomId === "midnight-observatory") {
    const lum = (red + green + blue) / 3;
    const max = Math.max(red, green, blue);
    // Brass telescope and warm wood stay inside.
    if (red > 42 && green > 26 && red > blue + 2 && max < 175 && lum < 150) return false;
    // Night sky and nebula are cool/blue even when dark.
    if (blue >= red + 3 && blue > 18) return true;
    if (max > 155 && (blue > 80 || green > 120)) return true;
    // Day and sunset clouds / pale sky.
    if (lum > 120 && Math.max(red, green) + 8 >= blue) return true;
    // Dark dome wood and navy paneling stay inside the room.
    if (lum < 64 && blue <= red + 8) return false;
    if (max < 48) return false;
    return false;
  }
  if (red > 200 && green > 125 && blue < 105) return false;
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
  // Soft anti-aliased sky opening; exclude the telescope silhouette.
  if (roomId === "midnight-observatory") {
    const opening = openings.find((item) => item.shape === "ellipse");
    if (opening && opening.shape === "ellipse") {
      const soft = softObservatoryWindow(source, opening);
      if (soft) return soft;
    }
    erodeExterior(context);
    const soft = document.createElement("canvas");
    soft.width = IMAGE_W;
    soft.height = IMAGE_H;
    const ink = soft.getContext("2d");
    if (ink) {
      ink.filter = "blur(1.6px)";
      ink.drawImage(canvas, 0, 0);
      context.clearRect(0, 0, IMAGE_W, IMAGE_H);
      context.drawImage(soft, 0, 0);
    }
  }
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
type Flake = {
  x: number;
  y: number;
  speed: number;
  sway: number;
  phase: number;
  tilt: number;
  size: number;
  alpha: number;
  heavyOnly: boolean;
  home: Opening;
};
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

/**
 * Open garden seen through the doorway, in the 1280×720 plate.
 * The top edge sits under the beam and the left eave tiles.
 * The right edge stops at the shoji post. The bottom edge is the engawa sill.
 */
const GARDEN_TOP: readonly (readonly [number, number])[] = [
  [528, 116],
  [584, 102],
  [642, 86],
  [692, 44],
  [764, 28],
  [848, 18],
  [936, 11],
  [1020, 6],
  [1104, 4],
];
const GARDEN_BOTTOM: readonly (readonly [number, number])[] = [
  [528, 472],
  [620, 476],
  [740, 470],
  [880, 464],
  [1004, 458],
  [1104, 454],
];
const GARDEN_LEFT = GARDEN_TOP[0][0];
const GARDEN_RIGHT = GARDEN_TOP[GARDEN_TOP.length - 1][0];
const GARDEN_WATER: readonly (readonly [number, number])[] = [
  [658, 398],
  [714, 362],
  [792, 348],
  [862, 358],
  [904, 388],
  [886, 420],
  [808, 430],
  [724, 422],
  [664, 408],
];
const GARDEN_PATH: readonly (readonly [number, number])[] = [
  [552, 468],
  [624, 440],
  [714, 424],
  [802, 428],
  [846, 452],
  [788, 472],
  [676, 476],
  [564, 474],
];

type GardenDrop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  alpha: number;
  lean: number;
  gate: number;
  layer: 0 | 1 | 2;
};

type GardenRipple = { x: number; y: number; age: number; life: number; reach: number; heavyOnly: boolean };
type GardenSplash = { x: number; y: number; age: number; life: number; spin: number; heavyOnly: boolean };

function edgeAt(pts: readonly (readonly [number, number])[], x: number) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i += 1) {
    if (x <= pts[i][0]) {
      const span = pts[i][0] - pts[i - 1][0];
      const t = span === 0 ? 0 : (x - pts[i - 1][0]) / span;
      return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
    }
  }
  return pts[pts.length - 1][1];
}

function gardenLip(x: number) {
  return edgeAt(GARDEN_TOP, x);
}

function gardenFloor(x: number) {
  return edgeAt(GARDEN_BOTTOM, x);
}

function pointInPoly(x: number, y: number, poly: readonly (readonly [number, number])[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const yi = poly[i][1];
    const yj = poly[j][1];
    if ((yi > y) !== (yj > y)) {
      const xi = poly[i][0];
      const xj = poly[j][0];
      const cross = ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (x < cross) inside = !inside;
    }
  }
  return inside;
}

function spawnInPoly(poly: readonly (readonly [number, number])[]) {
  let minX = IMAGE_W;
  let maxX = 0;
  let minY = IMAGE_H;
  let maxY = 0;
  for (const [x, y] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let attempt = 0; attempt < 14; attempt += 1) {
    const x = minX + Math.random() * (maxX - minX);
    const y = minY + Math.random() * (maxY - minY);
    if (pointInPoly(x, y, poly)) return { x, y };
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

function traceGarden(pen: CanvasRenderingContext2D) {
  pen.beginPath();
  const top = GARDEN_TOP;
  const bottom = GARDEN_BOTTOM;
  pen.moveTo(top[0][0], top[0][1]);
  for (let i = 1; i < top.length; i += 1) pen.lineTo(top[i][0], top[i][1]);
  pen.lineTo(bottom[bottom.length - 1][0], bottom[bottom.length - 1][1]);
  for (let i = bottom.length - 2; i >= 0; i -= 1) pen.lineTo(bottom[i][0], bottom[i][1]);
  pen.closePath();
}

function clipGarden(pen: CanvasRenderingContext2D) {
  traceGarden(pen);
  pen.clip();
}

function buildGardenExterior() {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  traceGarden(pen);
  pen.fillStyle = "#fff";
  pen.fill();
  return canvas;
}

function gardenSpawnX() {
  const span = GARDEN_RIGHT - GARDEN_LEFT;
  if (Math.random() < 0.46) {
    const anchor = GARDEN_LEFT + Math.random() * span;
    const drift = (Math.random() + Math.random() - 1) * 42;
    return Math.min(GARDEN_RIGHT, Math.max(GARDEN_LEFT, anchor + drift));
  }
  return GARDEN_LEFT + Math.random() * span;
}

function seedGardenRain(): GardenDrop[] {
  const drops: GardenDrop[] = [];
  const add = (count: number, layer: 0 | 1 | 2) => {
    for (let i = 0; i < count; i += 1) {
      const far = layer === 0;
      const near = layer === 2;
      const wind = far ? 0.11 : near ? 0.22 : 0.16;
      const drop: GardenDrop = {
        x: 0,
        y: 0,
        speed: far ? 150 + Math.random() * 80 : near ? 320 + Math.random() * 130 : 210 + Math.random() * 90,
        length: far ? 18 + Math.random() * 14 : near ? 40 + Math.random() * 22 : 26 + Math.random() * 16,
        width: far ? 0.38 + Math.random() * 0.14 : near ? 0.62 + Math.random() * 0.22 : 0.46 + Math.random() * 0.16,
        alpha: far ? 0.14 + Math.random() * 0.08 : near ? 0.24 + Math.random() * 0.1 : 0.18 + Math.random() * 0.08,
        lean: wind + (Math.random() - 0.5) * 0.05,
        gate: Math.random(),
        layer,
      };
      drop.x = gardenSpawnX();
      const lip = gardenLip(drop.x);
      const floor = gardenFloor(drop.x);
      drop.y = lip + Math.random() * Math.max(12, floor - lip);
      drops.push(drop);
    }
  };
  add(520, 0);
  add(220, 1);
  add(72, 2);
  return drops;
}

function seedGardenRipples(): GardenRipple[] {
  const ripples: GardenRipple[] = [];
  for (let i = 0; i < 14; i += 1) {
    const spot = spawnInPoly(GARDEN_WATER);
    ripples.push({
      x: spot.x,
      y: spot.y,
      age: Math.random() * 2.6,
      life: 1.8 + Math.random() * 1.5,
      reach: 6 + Math.random() * 9,
      heavyOnly: i >= 6,
    });
  }
  return ripples;
}

function seedGardenSplashes(): GardenSplash[] {
  const splashes: GardenSplash[] = [];
  for (let i = 0; i < 12; i += 1) {
    const spot = spawnInPoly(GARDEN_PATH);
    splashes.push({
      x: spot.x,
      y: spot.y,
      age: Math.random() * 2.8,
      life: 1.6 + Math.random() * 1.8,
      spin: Math.random() * Math.PI,
      heavyOnly: i >= 4,
    });
  }
  return splashes;
}

function gardenInk(time: TimeOfDay, alpha: number) {
  if (time === "day") return { rgb: "34, 50, 66", alpha: Math.min(0.58, alpha * 1.25) };
  if (time === "sunset") return { rgb: "64, 48, 58", alpha: Math.min(0.5, alpha * 1.08) };
  return { rgb: "162, 182, 204", alpha: Math.min(0.38, alpha) };
}

function gardenDropVisible(drop: GardenDrop, heavy: boolean) {
  if (heavy) return true;
  if (drop.layer === 2) return drop.gate < 0.22;
  if (drop.layer === 1) return drop.gate < 0.46;
  return drop.gate < 0.52;
}

function recycleGardenDrop(drop: GardenDrop) {
  drop.x = gardenSpawnX();
  drop.y = gardenLip(drop.x) - Math.random() * 40;
}

let gardenRainLayer: HTMLCanvasElement | null = null;

function gardenRainInk(time: TimeOfDay) {
  if (time === "day") return "36, 52, 68";
  if (time === "sunset") return "72, 54, 64";
  return "170, 188, 208";
}

function drawGardenRain(pen: CanvasRenderingContext2D, drops: GardenDrop[], dt: number, amount: number, time: TimeOfDay, seconds: number) {
  const heavy = amount > 0.7;
  const gust = Math.sin(seconds * 0.17) * (heavy ? 0.03 : 0.012);
  if (!gardenRainLayer) {
    gardenRainLayer = document.createElement("canvas");
    gardenRainLayer.width = IMAGE_W;
    gardenRainLayer.height = IMAGE_H;
  }
  const inkPen = gardenRainLayer.getContext("2d");
  if (!inkPen) return;
  inkPen.setTransform(1, 0, 0, 1, 0, 0);
  inkPen.clearRect(0, 0, IMAGE_W, IMAGE_H);
  inkPen.lineCap = "round";
  const rgb = gardenRainInk(time);
  for (const drop of drops) {
    if (!gardenDropVisible(drop, heavy)) continue;
    const speed = drop.speed * (heavy ? 1.4 : 0.84);
    const lean = drop.lean * (heavy ? 1.4 : 1) + gust;
    drop.y += speed * dt;
    drop.x += speed * dt * lean;
    if (drop.y > gardenFloor(drop.x) || drop.x < GARDEN_LEFT - 24 || drop.x > GARDEN_RIGHT + 24) recycleGardenDrop(drop);
    const len = drop.length * (heavy ? 1.22 : 0.86);
    const x1 = drop.x;
    const y1 = drop.y;
    const x0 = x1 - lean * len;
    const y0 = y1 - len;
    const depth = drop.layer === 0 ? 0.7 : drop.layer === 2 ? 1 : 0.84;
    const alpha = Math.min(time === "night" ? 0.26 : 0.42, drop.alpha * depth * (heavy ? 1.05 : 0.82));
    const shade = inkPen.createLinearGradient(x0, y0, x1, y1);
    shade.addColorStop(0, `rgba(${rgb}, 0)`);
    shade.addColorStop(0.14, `rgba(${rgb}, ${(alpha * 0.55).toFixed(3)})`);
    shade.addColorStop(0.55, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    shade.addColorStop(0.9, `rgba(${rgb}, ${(alpha * 0.8).toFixed(3)})`);
    shade.addColorStop(1, `rgba(${rgb}, ${(alpha * 0.25).toFixed(3)})`);
    inkPen.strokeStyle = shade;
    inkPen.lineWidth = drop.width;
    inkPen.beginPath();
    inkPen.moveTo(x0, y0);
    inkPen.lineTo(x1, y1);
    inkPen.stroke();
  }
  pen.save();
  pen.filter = heavy ? "blur(0.6px)" : "blur(0.75px)";
  pen.drawImage(gardenRainLayer, 0, 0);
  pen.filter = "none";
  pen.restore();
}

function drawGardenSurface(
  pen: CanvasRenderingContext2D,
  ripples: GardenRipple[],
  splashes: GardenSplash[],
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
) {
  const heavy = amount > 0.7;
  const ink = gardenInk(time, heavy ? 0.46 : 0.3);
  for (const ripple of ripples) {
    if (ripple.heavyOnly && !heavy) continue;
    ripple.age += dt * (heavy ? 1.15 : 0.75);
    if (ripple.age > ripple.life) {
      const spot = spawnInPoly(GARDEN_WATER);
      ripple.x = spot.x;
      ripple.y = spot.y;
      ripple.age = 0;
      ripple.life = (heavy ? 1.15 : 1.7) + Math.random() * 1.2;
      ripple.reach = (heavy ? 8 : 6) + Math.random() * (heavy ? 12 : 8);
    }
    const t = ripple.age / ripple.life;
    const alpha = ink.alpha * (1 - t) * (1 - t * 0.35) * (heavy ? 0.9 : 0.7);
    if (alpha < 0.025) continue;
    pen.strokeStyle = `rgba(${ink.rgb}, ${alpha.toFixed(3)})`;
    pen.lineWidth = 0.55;
    pen.beginPath();
    pen.ellipse(
      ripple.x,
      ripple.y,
      ripple.reach * (0.28 + t * 1.05),
      ripple.reach * (0.05 + t * 0.14),
      Math.sin(seconds * 0.15 + ripple.x * 0.01) * 0.04,
      0,
      Math.PI * 2,
    );
    pen.stroke();
  }
  for (const splash of splashes) {
    if (splash.heavyOnly && !heavy) continue;
    splash.age += dt * (heavy ? 1.05 : 0.55);
    if (splash.age > splash.life) {
      const spot = spawnInPoly(GARDEN_PATH);
      splash.x = spot.x;
      splash.y = spot.y;
      splash.age = 0;
      splash.life = (heavy ? 1.1 : 2.1) + Math.random() * (heavy ? 1.1 : 1.6);
      splash.spin = Math.random() * Math.PI;
    }
    const visible = heavy ? 0.2 : 0.14;
    if (splash.age > visible) continue;
    const t = splash.age / visible;
    const alpha = ink.alpha * (1 - t) * (heavy ? 1.05 : 0.8);
    if (alpha < 0.04) continue;
    pen.strokeStyle = `rgba(${ink.rgb}, ${alpha.toFixed(3)})`;
    pen.lineWidth = 0.55;
    pen.lineCap = "round";
    const rise = (1.6 + t * 2.4) * (heavy ? 1.2 : 1);
    pen.beginPath();
    pen.moveTo(splash.x, splash.y);
    pen.lineTo(splash.x + Math.sin(splash.spin) * 0.8, splash.y - rise);
    pen.stroke();
  }
}

type LibraryDrop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  alpha: number;
  lean: number;
  heavyOnly: boolean;
  home: Opening;
};

type LibraryBead = {
  x: number;
  y: number;
  speed: number;
  size: number;
  tail: number;
  lean: number;
  heavyOnly: boolean;
  home: Opening;
};

/** Night glass only. The day and sunset plates share these panes, so the mask comes from the night painting. */
async function buildLibraryExterior(image: HTMLImageElement) {
  const src = image.currentSrc || image.src;
  const pixels = src.includes("midnight-library-day") || src.includes("midnight-library-sunset")
    ? await readPlateSrc("/rooms/midnight-library.jpg")
    : readPlate(image);
  if (!pixels) return null;
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const masked = context.createImageData(IMAGE_W, IMAGE_H);
  const glass = libraryGlass(pixels);
  for (let index = 0; index < glass.length; index += 1) {
    if (!glass[index]) continue;
    const offset = index * 4;
    masked.data[offset] = 255;
    masked.data[offset + 1] = 255;
    masked.data[offset + 2] = 255;
    masked.data[offset + 3] = 255;
  }
  context.putImageData(masked, 0, 0);
  return canvas;
}

function libraryGlass(pixels: Uint8ClampedArray) {
  const glass = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let index = 0, offset = 0; index < glass.length; index += 1, offset += 4) {
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    if (blue > red + 10 && blue > 30 && blue + 4 >= green && red < 80 && green < blue + 8) glass[index] = 1;
  }
  const seen = new Uint8Array(glass.length);
  const keep = new Uint8Array(glass.length);
  for (let index = 0; index < glass.length; index += 1) {
    if (!glass[index] || seen[index]) continue;
    const stack = [index];
    seen[index] = 1;
    const cells: number[] = [];
    let minX = IMAGE_W;
    let maxX = 0;
    let minY = IMAGE_H;
    let maxY = 0;
    while (stack.length > 0) {
      const current = stack.pop() ?? 0;
      cells.push(current);
      const x = current % IMAGE_W;
      const y = Math.floor(current / IMAGE_W);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const neighbors = [current - 1, current + 1, current - IMAGE_W, current + IMAGE_W];
      for (const next of neighbors) {
        if (next < 0 || next >= glass.length || seen[next] || !glass[next]) continue;
        const nx = next % IMAGE_W;
        if (Math.abs(nx - x) > 1) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (cells.length < 220 || maxX - minX < 18 || minY > 430 || maxX > 760 || minX < 48) continue;
    for (const cell of cells) keep[cell] = 1;
  }
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 1; x < IMAGE_W - 1; x += 1) {
      const index = y * IMAGE_W + x;
      if (keep[index]) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 78) continue;
      const around = keep[index - 1] + keep[index + 1] + keep[index - IMAGE_W] + keep[index + IMAGE_W];
      if (around >= 3) keep[index] = 1;
    }
  }
  const tight = new Uint8Array(keep);
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 1; x < IMAGE_W - 1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!keep[index]) continue;
      const neighbors = [index - 1, index + 1, index - IMAGE_W, index + IMAGE_W];
      for (const next of neighbors) {
        if (keep[next]) continue;
        const offset = next * 4;
        const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
        if (lum < 36) {
          tight[index] = 0;
          break;
        }
      }
    }
  }
  return tight;
}

/** The café windows, taken from the night plate so the lamp and plants stay out of the rain. */
async function buildCafeExterior(image: HTMLImageElement) {
  const src = image.currentSrc || image.src;
  const pixels = src.includes("night-cafe-day") || src.includes("night-cafe-sunset")
    ? await readPlateSrc("/rooms/night-cafe.jpg")
    : readPlate(image);
  if (!pixels) return null;
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const masked = context.createImageData(IMAGE_W, IMAGE_H);
  const glass = cafeGlass(pixels);
  for (let index = 0; index < glass.length; index += 1) {
    if (!glass[index]) continue;
    const offset = index * 4;
    masked.data[offset] = 255;
    masked.data[offset + 1] = 255;
    masked.data[offset + 2] = 255;
    masked.data[offset + 3] = 255;
  }
  context.putImageData(masked, 0, 0);
  return canvas;
}

function cafeGlass(pixels: Uint8ClampedArray) {
  const glass = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let index = 0, offset = 0; index < glass.length; index += 1, offset += 4) {
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    if (blue > red + 6 && blue > 28 && blue + 6 >= green && red < 95 && green < blue + 12) glass[index] = 1;
  }
  const seen = new Uint8Array(glass.length);
  const keep = new Uint8Array(glass.length);
  for (let index = 0; index < glass.length; index += 1) {
    if (!glass[index] || seen[index]) continue;
    const stack = [index];
    seen[index] = 1;
    const cells: number[] = [];
    let minX = IMAGE_W;
    let maxX = 0;
    let minY = IMAGE_H;
    let maxY = 0;
    while (stack.length > 0) {
      const current = stack.pop() ?? 0;
      cells.push(current);
      const x = current % IMAGE_W;
      const y = Math.floor(current / IMAGE_W);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const neighbors = [current - 1, current + 1, current - IMAGE_W, current + IMAGE_W];
      for (const next of neighbors) {
        if (next < 0 || next >= glass.length || seen[next] || !glass[next]) continue;
        const nx = next % IMAGE_W;
        if (Math.abs(nx - x) > 1) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    const width = maxX - minX;
    const height = maxY - minY;
    const street = cells.length >= 180 && width >= 10 && minX >= 820 && minY <= 430;
    const sidePane = cells.length >= 70 && minX >= 560 && maxX <= 760 && height >= 22 && minY <= 360 && maxY <= 390;
    if (!street && !sidePane) continue;
    for (const cell of cells) keep[cell] = 1;
  }
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 820; x < IMAGE_W - 1; x += 1) {
      const index = y * IMAGE_W + x;
      if (keep[index]) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 90) continue;
      const around = keep[index - 1] + keep[index + 1] + keep[index - IMAGE_W] + keep[index + IMAGE_W];
      if (around >= 3) keep[index] = 1;
    }
  }
  const tight = new Uint8Array(keep);
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 1; x < IMAGE_W - 1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!keep[index]) continue;
      const neighbors = [index - 1, index + 1, index - IMAGE_W, index + IMAGE_W];
      for (const next of neighbors) {
        if (keep[next]) continue;
        const offset = next * 4;
        const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
        if (lum < 32) {
          tight[index] = 0;
          break;
        }
      }
    }
  }
  return tight;
}

function seedLibraryRain(roomId = "midnight-library"): LibraryDrop[] {
  const drops: LibraryDrop[] = [];
  const cafe = roomId === "night-cafe";
  for (const opening of atmosphereFor(roomId).openings) {
    if (opening.shape === "ellipse") continue;
    const width = opening.x1 - opening.x0;
    const height = opening.y1 - opening.y0;
    const area = width * height;
    const spawn = (heavyOnly: boolean) => {
      const roll = Math.random();
      const far = roll < (heavyOnly ? 0.58 : 0.42);
      const mid = roll < (heavyOnly ? 0.88 : 0.8);
      drops.push({
        x: opening.x0 + 6 + Math.random() * Math.max(8, width - 12),
        y: opening.y0 + Math.random() * height,
        speed: far ? 70 + Math.random() * 80 : mid ? 140 + Math.random() * 100 : 210 + Math.random() * 110,
        length: far ? 5 + Math.random() * 7 : mid ? 8 + Math.random() * 11 : 12 + Math.random() * 12,
        width: far ? 0.28 + Math.random() * 0.16 : mid ? 0.38 + Math.random() * 0.18 : 0.48 + Math.random() * 0.2,
        alpha: far ? 0.08 + Math.random() * 0.08 : mid ? 0.14 + Math.random() * 0.1 : 0.22 + Math.random() * 0.12,
        lean: -0.05 + Math.random() * 0.38,
        heavyOnly,
        home: opening,
      });
    };
    const lightCount = Math.max(cafe ? 18 : 22, Math.round(area / (cafe ? 520 : 680)));
    for (let i = 0; i < lightCount; i += 1) spawn(false);
    for (let i = 0; i < Math.round(lightCount * (cafe ? 3.65 : 2.45)); i += 1) spawn(true);
  }
  return drops;
}

function seedLibraryBeads(roomId = "midnight-library"): LibraryBead[] {
  const beads: LibraryBead[] = [];
  const cafe = roomId === "night-cafe";
  for (const opening of atmosphereFor(roomId).openings) {
    if (opening.shape === "ellipse") continue;
    const width = opening.x1 - opening.x0;
    const height = opening.y1 - opening.y0;
    const spawn = (heavyOnly: boolean) => {
      beads.push({
        x: opening.x0 + 8 + Math.random() * Math.max(8, width - 16),
        y: opening.y0 + Math.random() * height,
        speed: 5 + Math.random() * 11,
        size: 0.45 + Math.random() * 0.35,
        tail: 3.2 + Math.random() * 4.2,
        lean: -0.4 + Math.random() * 0.8,
        heavyOnly,
        home: opening,
      });
    };
    const count = Math.max(cafe ? 4 : 3, Math.round(width / (cafe ? 36 : 46)));
    for (let i = 0; i < count; i += 1) spawn(false);
    for (let i = 0; i < (cafe ? Math.round(count * 1.9) : Math.max(3, Math.round(count * 0.8))); i += 1) spawn(true);
  }
  return beads;
}

function libraryInk(time: TimeOfDay, alpha: number, warm = false) {
  const ink = Math.max(0, Math.min(0.38, alpha));
  if (time === "day") return `rgba(36, 46, 58, ${ink})`;
  if (time === "sunset") return `rgba(72, 58, 68, ${ink})`;
  if (warm) return `rgba(168, 156, 146, ${ink})`;
  return `rgba(156, 170, 186, ${ink})`;
}

function drawLibraryRain(
  pen: CanvasRenderingContext2D,
  drops: LibraryDrop[],
  dt: number,
  amount: number,
  time: TimeOfDay,
  seconds: number,
  warm = false,
) {
  const heavy = amount > 0.7;
  const gust = Math.sin(seconds * 0.35) * 0.028;
  const pace = heavy ? 1.05 : 0.82;
  pen.lineCap = "butt";
  for (const drop of drops) {
    if (drop.heavyOnly && !heavy) continue;
    if (drop.home.shape === "ellipse") continue;
    const box = drop.home;
    const lean = drop.lean + gust;
    drop.y += drop.speed * dt * pace;
    drop.x += drop.speed * dt * pace * lean;
    if (drop.y - drop.length > box.y1 || drop.x < box.x0 - 12 || drop.x > box.x1 + 12) {
      drop.y = box.y0 - Math.random() * 28;
      drop.x = box.x0 + 6 + Math.random() * Math.max(8, box.x1 - box.x0 - 12);
    }
    pen.strokeStyle = libraryInk(time, warm ? drop.alpha * 1.15 : drop.alpha, warm);
    pen.lineWidth = warm ? drop.width * 0.8 : drop.width;
    const x1 = drop.x - drop.length * lean;
    const y1 = drop.y - drop.length;
    pen.beginPath();
    pen.moveTo(x1, y1);
    pen.quadraticCurveTo((x1 + drop.x) / 2 + drop.lean * 1.4, (y1 + drop.y) / 2, drop.x, drop.y);
    pen.stroke();
  }
}

function drawLibraryBeads(pen: CanvasRenderingContext2D, beads: LibraryBead[], dt: number, amount: number, warm = false) {
  const heavy = amount > 0.7;
  for (const bead of beads) {
    if (bead.heavyOnly && !heavy) continue;
    if (bead.home.shape === "ellipse") continue;
    const box = bead.home;
    bead.y += bead.speed * dt * (heavy ? 1.35 : 1);
    bead.x += Math.sin(bead.y * 0.08 + bead.size) * 6 * dt;
    if (bead.y > box.y1 - 4 || bead.x < box.x0 + 4 || bead.x > box.x1 - 4) {
      bead.y = box.y0 + Math.random() * 20;
      bead.x = box.x0 + 8 + Math.random() * Math.max(8, box.x1 - box.x0 - 16);
    }
    const head = bead.size;
    const trail = Math.min(bead.tail, 7);
    const streak = warm ? "168, 154, 142" : "150, 166, 182";
    const beadTone = warm ? "186, 172, 158" : "176, 188, 200";
    pen.strokeStyle = `rgba(${streak}, ${warm ? 0.2 : heavy ? 0.28 : 0.2})`;
    pen.lineWidth = warm ? 0.28 : 0.35;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(bead.x + bead.lean * 0.2, bead.y - trail);
    pen.lineTo(bead.x, bead.y - head);
    pen.stroke();
    pen.fillStyle = `rgba(${beadTone}, ${warm ? 0.24 : heavy ? 0.34 : 0.24})`;
    pen.beginPath();
    pen.ellipse(bead.x, bead.y, head * 0.55, head, 0, 0, Math.PI * 2);
    pen.fill();
  }
}

/** The cabin panes, taken from the night plate so the mullions, sill, and curtain stay indoors. */
async function buildCabinExterior(image: HTMLImageElement) {
  const src = image.currentSrc || image.src;
  const pixels = src.includes("snowy-cabin-day") || src.includes("snowy-cabin-sunset")
    ? await readPlateSrc("/rooms/snowy-cabin.jpg")
    : readPlate(image);
  if (!pixels) return null;
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const masked = context.createImageData(IMAGE_W, IMAGE_H);
  const glass = cabinGlass(pixels);
  for (let index = 0; index < glass.length; index += 1) {
    if (!glass[index]) continue;
    const offset = index * 4;
    masked.data[offset] = 255;
    masked.data[offset + 1] = 255;
    masked.data[offset + 2] = 255;
    masked.data[offset + 3] = 255;
  }
  context.putImageData(masked, 0, 0);
  return canvas;
}

function cabinGlass(pixels: Uint8ClampedArray) {
  const glass = new Uint8Array(IMAGE_W * IMAGE_H);
  const woodAt = (index: number) => {
    const offset = index * 4;
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    return red > blue + 6 && blue < 58 && red > 18 && green < red + 16;
  };
  for (const opening of atmosphereFor("snowy-cabin").openings) {
    if (opening.shape !== "rect") continue;
    const x0 = Math.max(1, Math.floor(opening.x0));
    const y0 = Math.max(1, Math.floor(opening.y0));
    const x1 = Math.min(IMAGE_W - 1, Math.ceil(opening.x1));
    const y1 = Math.min(IMAGE_H - 1, Math.ceil(opening.y1));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const index = y * IMAGE_W + x;
        if (woodAt(index)) continue;
        glass[index] = 1;
      }
    }
  }
  const tight = new Uint8Array(glass);
  for (let y = 1; y < IMAGE_H - 1; y += 1) {
    for (let x = 1; x < IMAGE_W - 1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!glass[index]) continue;
      const neighbors = [index - 1, index + 1, index - IMAGE_W, index + IMAGE_W];
      for (const next of neighbors) {
        if (glass[next] || !woodAt(next)) continue;
        tight[index] = 0;
        break;
      }
    }
  }
  return tight;
}

function seedSnow(openings: Opening[]): Flake[] {
  const flakes: Flake[] = [];
  for (const opening of openings) {
    const box = openingBounds(opening);
    const width = box.x1 - box.x0;
    const height = box.y1 - box.y0;
    const area = width * height;
    const spawn = (heavyOnly: boolean) => {
      const roll = Math.random();
      const far = roll < (heavyOnly ? 0.55 : 0.4);
      const mid = roll < (heavyOnly ? 0.86 : 0.78);
      flakes.push({
        x: box.x0 + 3 + Math.random() * Math.max(4, width - 6),
        y: box.y0 + Math.random() * height,
        speed: far ? 22 + Math.random() * 14 : mid ? 36 + Math.random() * 18 : 52 + Math.random() * 22,
        sway: 8 + Math.random() * 12,
        phase: Math.random() * Math.PI * 2,
        tilt: -0.4 + Math.random() * 0.8,
        size: far ? 0.65 + Math.random() * 0.4 : mid ? 0.95 + Math.random() * 0.45 : 1.3 + Math.random() * 0.5,
        alpha: far ? 0.26 + Math.random() * 0.12 : mid ? 0.34 + Math.random() * 0.12 : 0.42 + Math.random() * 0.12,
        heavyOnly,
        home: opening,
      });
    };
    const lightCount = Math.max(8, Math.round(area / 900));
    for (let i = 0; i < lightCount; i += 1) spawn(false);
    for (let i = 0; i < Math.round(lightCount * 2.4); i += 1) spawn(true);
  }
  return flakes;
}

function drawSnow(pen: CanvasRenderingContext2D, flakes: Flake[], dt: number, level: number, seconds: number) {
  const wind = Math.sin(seconds * 0.28) * 14;
  const baseFade = Math.min(1, level / 0.36);
  const heavyFade = level > 0.5 ? Math.min(1, (level - 0.5) / 0.28) : 0;
  for (const flake of flakes) {
    const fade = flake.heavyOnly ? heavyFade : baseFade;
    const box = openingBounds(flake.home);
    const drift = wind + Math.sin(seconds * 0.45 + flake.phase) * flake.sway;
    flake.y += flake.speed * dt;
    flake.x += drift * dt;
    if (flake.y > box.y1 + 2) {
      flake.y = box.y0 - 4 - Math.random() * 12;
      flake.x = box.x0 + 3 + Math.random() * Math.max(4, box.x1 - box.x0 - 6);
    }
    if (flake.x < box.x0 - 2) flake.x = box.x1 - 3;
    if (flake.x > box.x1 + 2) flake.x = box.x0 + 3;
    if (fade <= 0) continue;
    pen.fillStyle = `rgba(214, 224, 234, ${flake.alpha * fade})`;
    pen.beginPath();
    pen.ellipse(flake.x, flake.y, flake.size * 0.85, flake.size * 1.15, flake.tilt, 0, Math.PI * 2);
    pen.fill();
  }
}

type PaintedDrift = {
  cover: HTMLCanvasElement;
  sprite: HTMLCanvasElement;
  window: HTMLCanvasElement;
  kind: "day" | "sunset";
};

/**
 * Lift painted clouds off the day and sunset plates, clipped to a soft window
 * mask that follows the real arched opening and excludes the telescope.
 */
async function buildPaintedDrift(image: HTMLImageElement, openings: Opening[]): Promise<PaintedDrift | null> {
  const opening = openings.find((item) => item.shape === "ellipse");
  if (!opening || opening.shape !== "ellipse") return null;
  const pixels = readPlate(image);
  if (!pixels) return null;

  let lumSum = 0;
  let lumCount = 0;
  let blueCount = 0;
  const { cx, cy, rx, ry } = opening;
  const x0 = Math.max(0, Math.floor(cx - rx - 8));
  const x1 = Math.min(IMAGE_W - 1, Math.ceil(cx + rx + 8));
  const y0 = Math.max(0, Math.floor(cy - ry - 8));
  const y1 = Math.min(IMAGE_H - 1, Math.ceil(cy + ry + 8));
  const normal = emptyNormal(6);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 1.05) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      lumSum += lum;
      lumCount += 1;
      if (blue > red + 16 && blue > 145 && lum < 210 && red < 200 && !isTelescopePixel(red, green, blue, lum)) {
        addSample(normal, [1, nx, ny, nx * nx, ny * ny, nx * ny], red, green, blue);
        blueCount += 1;
      }
    }
  }
  if (lumCount < 1000 || lumSum / lumCount < 80) return null;

  // Metal silhouette always from the day plate so sunset orange is not treated as brass.
  const maskPixels = blueCount > 8000 ? pixels : await readPlateSrc("/rooms/midnight-observatory-day.jpg");
  if (!maskPixels) return null;
  const metal = barrelMask(maskPixels, opening);
  const window = softObservatoryWindow(maskPixels, opening, metal) ?? softObservatoryWindow(pixels, opening, metal);
  if (!window) return null;
  if (blueCount > 8000) return paintDayDrift(pixels, opening, metal, normal, window);
  return paintSunsetDrift(pixels, opening, metal, window);
}

function readPlate(image: HTMLImageElement) {
  const sample = document.createElement("canvas");
  sample.width = IMAGE_W;
  sample.height = IMAGE_H;
  const pen = sample.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  return pen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
}

function readPlateSrc(src: string) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => readPlate(image)).catch(() => null);
}

/** Soft anti-aliased sky opening; telescope and interior stay out. */
function softObservatoryWindow(
  pixels: Uint8ClampedArray,
  opening: { cx: number; cy: number; rx: number; ry: number },
  metal?: Uint8Array,
) {
  const scope = metal ?? barrelMask(pixels, opening);
  const alpha = new Float32Array(IMAGE_W * IMAGE_H);
  const { cx, cy, rx, ry } = opening;
  const x0 = Math.max(0, Math.floor(cx - rx - 12));
  const x1 = Math.min(IMAGE_W - 1, Math.ceil(cx + rx + 12));
  const y0 = Math.max(0, Math.floor(cy - ry - 12));
  const y1 = Math.min(IMAGE_H - 1, Math.ceil(cy + ry + 12));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (scope[index]) continue;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const rim = Math.sqrt(nx * nx + ny * ny);
      // Soft ellipse falloff — the real window is circular/arched, not a hard stamp.
      const edge = rim <= 0.9 ? 1 : rim >= 1.02 ? 0 : 1 - (rim - 0.9) / 0.12;
      if (edge <= 0) continue;
      const offset = index * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      if (!isObservatorySky(red, green, blue, lum)) continue;
      // Keep the dark sill and wood rail below the glass out of the sky.
      if (y > cy + ry * 0.72 && lum < 120 && blue < 110) continue;
      alpha[index] = edge;
    }
  }
  // Carve a soft hole around the telescope so no sky wash or cloud sits on brass.
  const carve = dilateMask(scope, 10, x0, Math.max(0, Math.floor(cy - 40)), x1, Math.min(IMAGE_H - 1, Math.ceil(cy + ry + 90)));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!carve[index] || alpha[index] <= 0) continue;
      alpha[index] *= 0;
    }
  }
  const plate = emptyPlate();
  for (let i = 0; i < alpha.length; i += 1) {
    const a = Math.round(Math.max(0, Math.min(1, alpha[i])) * 255);
    if (!a) continue;
    const offset = i * 4;
    plate.data[offset] = 255;
    plate.data[offset + 1] = 255;
    plate.data[offset + 2] = 255;
    plate.data[offset + 3] = a;
  }
  const hard = plateOf(plate);
  const soft = document.createElement("canvas");
  soft.width = IMAGE_W;
  soft.height = IMAGE_H;
  const ink = soft.getContext("2d");
  if (!ink) return hard;
  ink.filter = "blur(1.8px)";
  ink.drawImage(hard, 0, 0);
  return soft;
}

function isObservatorySky(red: number, green: number, blue: number, lum: number) {
  if (isTelescopePixel(red, green, blue, lum)) return false;
  // Day blue / pale sky and white cloud.
  if (blue > 110 && lum > 95 && blue + 8 >= red) return true;
  if (lum > 175 && Math.abs(red - blue) < 40 && green > 140) return true;
  // Sunset peach / rose / violet sky.
  if (red > 150 && green > 70 && lum > 100 && (red > blue || blue > 120)) return true;
  if (red > 120 && blue > 130 && green > 80 && lum > 110) return true;
  return false;
}

/** Brass barrel, warm flare, and dark metal on the day plate. */
function barrelMask(pixels: Uint8ClampedArray, opening: { cx: number; cy: number; rx: number; ry: number }) {
  const { cx, cy, rx, ry } = opening;
  const brass = new Uint8Array(IMAGE_W * IMAGE_H);
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(IMAGE_W - 1, Math.ceil(cx + rx + 24));
  const y0 = Math.max(0, Math.floor(cy - 70));
  const y1 = Math.min(IMAGE_H - 1, Math.ceil(cy + ry + 100));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      // Scope lives in the lower-right of the opening.
      if (y < cy - 50 && x < cx - 40) continue;
      if (x < cx - 180) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      if (isTelescopePixel(red, green, blue, lum)) brass[y * IMAGE_W + x] = 1;
    }
  }
  return dilateMask(brass, 8, x0, y0, x1, y1);
}

function paintDayDrift(
  pixels: Uint8ClampedArray,
  opening: { cx: number; cy: number; rx: number; ry: number },
  metal: Uint8Array,
  normal: Normal,
  windowMask: HTMLCanvasElement,
): PaintedDrift | null {
  const coef = solveNormal(normal);
  if (!coef) return null;
  const { cx, cy, rx, ry } = opening;
  const cover = emptyPlate();
  const sprite = emptyPlate();
  const strength = new Uint8Array(IMAGE_W * IMAGE_H);
  const windowAlpha = readAlpha(windowMask);
  const x0 = Math.max(0, Math.floor(cx - rx - 8));
  const x1 = Math.min(IMAGE_W - 1, Math.ceil(cx + rx + 8));
  const y0 = Math.max(0, Math.floor(cy - ry - 8));
  const y1 = Math.min(IMAGE_H - 1, Math.ceil(cy + ry + 8));
  const nearScope = dilateMask(metal, 18, x0, y0, x1, Math.min(IMAGE_H - 1, y1 + 40));

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (!windowAlpha[index] || nearScope[index]) continue;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const offset = index * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      const pale = blue > red + 18;
      const warm = red + 4 >= blue && green + 2 >= blue && lum > 168 && blue > 100;
      if (pale || !warm) continue;
      const fit = applyCoef(coef, [1, nx, ny, nx * nx, ny * ny, nx * ny]);
      const alpha = Math.min(1, Math.max(0, (lum - (fit[0] + fit[1] + fit[2]) / 3 - 8) / 36));
      if (alpha > 0.48) strength[index] = 1;
    }
  }
  // Mild grow — large dilate was painting a grey cloud blob beside the telescope.
  const body = dilateMask(erodeMask(strength, 2, x0, y0, x1, y1), 6, x0, y0, x1, y1);
  let clouds = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      const maskA = windowAlpha[index] / 255;
      if (maskA <= 0.04 || nearScope[index]) continue;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const offset = index * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      if (lum < 80) continue;
      const fit = applyCoef(coef, [1, nx, ny, nx * nx, ny * ny, nx * ny]);
      const pale = blue > red + 18;
      const warm = red + 4 >= blue && green + 2 >= blue && lum > 168 && blue > 100;
      const alpha = !pale && warm ? Math.min(1, Math.max(0, (lum - (fit[0] + fit[1] + fit[2]) / 3 - 8) / 36)) : 0;
      const inCloud = body[index] === 1 && alpha > 0.08;
      if (!inCloud) continue;
      cover.data[offset] = fit[0];
      cover.data[offset + 1] = fit[1];
      cover.data[offset + 2] = fit[2];
      cover.data[offset + 3] = Math.round(maskA * 255);
      sprite.data[offset] = red;
      sprite.data[offset + 1] = green;
      sprite.data[offset + 2] = blue;
      sprite.data[offset + 3] = Math.round(alpha * maskA * 255);
      clouds += 1;
    }
  }
  if (clouds < 1200) return null;
  return { cover: plateOf(cover), sprite: plateOf(sprite), window: windowMask, kind: "day" };
}

function paintSunsetDrift(
  pixels: Uint8ClampedArray,
  opening: { cx: number; cy: number; rx: number; ry: number },
  metal: Uint8Array,
  windowMask: HTMLCanvasElement,
): PaintedDrift | null {
  const { cx, cy, rx, ry } = opening;
  const windowAlpha = readAlpha(windowMask);
  const x0 = Math.max(0, Math.floor(cx - rx - 8));
  const x1 = Math.min(IMAGE_W - 1, Math.ceil(cx + rx + 8));
  const y0 = Math.max(0, Math.floor(cy - ry - 8));
  const y1 = Math.min(IMAGE_H - 1, Math.ceil(cy + ry + 8));
  const nearScope = dilateMask(metal, 22, x0, y0, x1, Math.min(IMAGE_H - 1, y1 + 50));
  const rowLum: number[][] = Array.from({ length: IMAGE_H }, () => []);

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (windowAlpha[index] < 20 || nearScope[index]) continue;
      const offset = index * 4;
      rowLum[y].push((pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3);
    }
  }

  const row = new Float32Array(IMAGE_H * 3);
  const known = new Uint8Array(IMAGE_H);
  for (let y = y0; y <= y1; y += 1) {
    const samples = rowLum[y];
    if (samples.length < 16) continue;
    const sorted = [...samples].sort((a, b) => a - b);
    const limit = sorted[Math.max(0, Math.floor(sorted.length * 0.35))];
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (windowAlpha[index] < 20 || nearScope[index]) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum > limit + 0.5) continue;
      red += pixels[offset];
      green += pixels[offset + 1];
      blue += pixels[offset + 2];
      count += 1;
    }
    if (count < 8) continue;
    row[y * 3] = red / count;
    row[y * 3 + 1] = green / count;
    row[y * 3 + 2] = blue / count;
    known[y] = 1;
  }
  let previous = -1;
  for (let y = 0; y < IMAGE_H; y += 1) {
    if (known[y]) previous = y;
    else if (previous >= 0) {
      row[y * 3] = row[previous * 3];
      row[y * 3 + 1] = row[previous * 3 + 1];
      row[y * 3 + 2] = row[previous * 3 + 2];
    }
  }
  let next = -1;
  for (let y = IMAGE_H - 1; y >= 0; y -= 1) {
    if (known[y]) next = y;
    else if (next >= 0 && row[y * 3] === 0 && row[y * 3 + 2] === 0) {
      row[y * 3] = row[next * 3];
      row[y * 3 + 1] = row[next * 3 + 1];
      row[y * 3 + 2] = row[next * 3 + 2];
    }
  }
  for (let channel = 0; channel < 3; channel += 1) {
    const column = new Float32Array(IMAGE_H);
    for (let y = 0; y < IMAGE_H; y += 1) column[y] = row[y * 3 + channel];
    const smooth = smoothColumn(column, 22);
    for (let y = 0; y < IMAGE_H; y += 1) row[y * 3 + channel] = smooth[y];
  }

  const strength = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = y0; y <= y1; y += 1) {
    const fitLum = (row[y * 3] + row[y * 3 + 1] + row[y * 3 + 2]) / 3;
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      if (windowAlpha[index] < 20 || nearScope[index]) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      const alpha = Math.min(1, Math.max(0, (lum - fitLum - 10) / 14));
      if (alpha > 0.5) strength[index] = 1;
    }
  }
  const body = dilateMask(erodeMask(strength, 2, x0, y0, x1, y1), 5, x0, y0, x1, y1);
  const cover = emptyPlate();
  const sprite = emptyPlate();
  let clouds = 0;
  for (let y = y0; y <= y1; y += 1) {
    const fitLum = (row[y * 3] + row[y * 3 + 1] + row[y * 3 + 2]) / 3;
    for (let x = x0; x <= x1; x += 1) {
      const index = y * IMAGE_W + x;
      const maskA = windowAlpha[index] / 255;
      if (maskA <= 0.04) continue;
      const offset = index * 4;
      // Soft-window sky fill — no hard oval stamp.
      cover.data[offset] = Math.round(row[y * 3] || 180);
      cover.data[offset + 1] = Math.round(row[y * 3 + 1] || 110);
      cover.data[offset + 2] = Math.round(row[y * 3 + 2] || 120);
      cover.data[offset + 3] = Math.round(maskA * 255);
      if (!body[index] || nearScope[index]) continue;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      const alpha = Math.min(1, Math.max(0, (lum - fitLum - 10) / 14));
      if (alpha <= 0.15) continue;
      sprite.data[offset] = pixels[offset];
      sprite.data[offset + 1] = pixels[offset + 1];
      sprite.data[offset + 2] = pixels[offset + 2];
      sprite.data[offset + 3] = Math.round(alpha * maskA * 255);
      clouds += 1;
    }
  }
  if (clouds < 700) return null;
  return { cover: plateOf(cover), sprite: plateOf(sprite), window: windowMask, kind: "sunset" };
}

let driftScratch: HTMLCanvasElement | null = null;

function drawPaintedDrift(pen: CanvasRenderingContext2D, drift: PaintedDrift, time: number, pace: number, sky: SkyWeather) {
  // Clear keeps the painted plate as-is so the dome rim stays clean.
  if (sky === "clear") return;
  if (!driftScratch) {
    driftScratch = document.createElement("canvas");
    driftScratch.width = IMAGE_W;
    driftScratch.height = IMAGE_H;
  }
  const ink = driftScratch.getContext("2d");
  if (!ink) return;
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.globalAlpha = 1;
  ink.globalCompositeOperation = "source-over";
  ink.clearRect(0, 0, IMAGE_W, IMAGE_H);
  ink.drawImage(drift.cover, 0, 0);
  const shift = pace > 0 ? ((time * 22 * pace) % IMAGE_W + IMAGE_W) % IMAGE_W : 0;
  ink.drawImage(drift.sprite, shift, 0);
  if (shift > 0) ink.drawImage(drift.sprite, shift - IMAGE_W, 0);
  // Clip every sky/cloud pixel to the soft arched window, never over the telescope.
  ink.globalCompositeOperation = "destination-in";
  ink.drawImage(drift.window, 0, 0);
  ink.globalCompositeOperation = "source-over";
  pen.drawImage(driftScratch, 0, 0);
}

function readAlpha(mask: HTMLCanvasElement) {
  const alpha = new Uint8Array(IMAGE_W * IMAGE_H);
  const pen = mask.getContext("2d", { willReadFrequently: true });
  if (!pen) return alpha;
  const data = pen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = data[i * 4 + 3];
  return alpha;
}

function smoothColumn(values: Float32Array, radius: number) {
  const out = new Float32Array(values.length);
  const sigma = radius / 2.2;
  const kernel: number[] = [];
  let weight = 0;
  for (let offset = -radius; offset <= radius; offset += 1) {
    const sample = Math.exp(-0.5 * (offset / sigma) ** 2);
    kernel.push(sample);
    weight += sample;
  }
  for (let y = 0; y < values.length; y += 1) {
    let sum = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
      const yy = Math.min(values.length - 1, Math.max(0, y + offset));
      sum += values[yy] * kernel[offset + radius];
    }
    out[y] = sum / weight;
  }
  return out;
}

function isBrass(red: number, green: number, blue: number, lum: number) {
  return red > 120 && green > 70 && red > blue + 50 && green > blue + 20 && blue < 120 && lum > 40 && lum < 200 && red > green;
}

function isTelescopePixel(red: number, green: number, blue: number, lum: number) {
  if (isBrass(red, green, blue, lum)) return true;
  // Dark barrel metal and warm lens-flare highlights on the scope.
  if (lum < 95 && red > green && red > blue && red > 35 && red > blue + 12) return true;
  if (red > 155 && green > 95 && blue < 110 && red > blue + 35 && red >= green) return true;
  return false;
}

function erodeMask(source: Uint8Array, radius: number, x0: number, y0: number, x1: number, y1: number) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const r2 = radius * radius;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!source[y * IMAGE_W + x]) continue;
      let keep = true;
      for (let yy = y - radius; yy <= y + radius && keep; yy += 1) {
        for (let xx = x - radius; xx <= x + radius; xx += 1) {
          const dx = xx - x;
          const dy = yy - y;
          if (dx * dx + dy * dy > r2) continue;
          if (yy < 0 || xx < 0 || yy >= IMAGE_H || xx >= IMAGE_W || !source[yy * IMAGE_W + xx]) {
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

function dilateMask(source: Uint8Array, radius: number, x0: number, y0: number, x1: number, y1: number) {
  const out = new Uint8Array(source);
  const r2 = radius * radius;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!source[y * IMAGE_W + x]) continue;
      const yy0 = Math.max(0, y - radius);
      const yy1 = Math.min(IMAGE_H - 1, y + radius);
      const xx0 = Math.max(0, x - radius);
      const xx1 = Math.min(IMAGE_W - 1, x + radius);
      for (let yy = yy0; yy <= yy1; yy += 1) {
        const dy = yy - y;
        for (let xx = xx0; xx <= xx1; xx += 1) {
          const dx = xx - x;
          if (dx * dx + dy * dy <= r2) out[yy * IMAGE_W + xx] = 1;
        }
      }
    }
  }
  return out;
}

type Normal = { ata: number[][]; atb: number[][] };

function emptyNormal(size: number): Normal {
  return {
    ata: Array.from({ length: size }, () => Array.from({ length: size }, () => 0)),
    atb: Array.from({ length: 3 }, () => Array.from({ length: size }, () => 0)),
  };
}

function addSample(normal: Normal, features: number[], red: number, green: number, blue: number) {
  const color = [red, green, blue];
  for (let row = 0; row < features.length; row += 1) {
    for (let col = 0; col < features.length; col += 1) normal.ata[row][col] += features[row] * features[col];
    for (let channel = 0; channel < 3; channel += 1) normal.atb[channel][row] += features[row] * color[channel];
  }
}

function solveNormal(normal: Normal) {
  const solved = normal.atb.map((column) => solveLinear(normal.ata, column));
  if (solved.some((column) => column == null)) return null;
  return solved as number[][];
}

function solveLinear(matrix: number[][], target: number[]) {
  const size = target.length;
  const rows = matrix.map((row, index) => [...row, target[index]]);
  for (let col = 0; col < size; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < size; row += 1) {
      if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    }
    if (Math.abs(rows[pivot][col]) < 1e-6) return null;
    if (pivot !== col) {
      const swap = rows[col];
      rows[col] = rows[pivot];
      rows[pivot] = swap;
    }
    const scale = rows[col][col];
    for (let entry = col; entry <= size; entry += 1) rows[col][entry] /= scale;
    for (let row = 0; row < size; row += 1) {
      if (row === col) continue;
      const factor = rows[row][col];
      for (let entry = col; entry <= size; entry += 1) rows[row][entry] -= factor * rows[col][entry];
    }
  }
  return rows.map((row) => row[size]);
}

function applyCoef(coef: number[][], features: number[]) {
  return coef.map((channel) => {
    let value = 0;
    for (let i = 0; i < features.length; i += 1) value += channel[i] * features[i];
    return Math.max(0, Math.min(255, Math.round(value)));
  });
}

function emptyPlate() {
  return new ImageData(IMAGE_W, IMAGE_H);
}

function plateOf(data: ImageData) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d");
  pen?.putImageData(data, 0, 0);
  return canvas;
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
