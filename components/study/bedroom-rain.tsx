"use client";

import { useEffect, useRef } from "react";
import { drawGlassDrop } from "@/components/study/glass-drop";
import type { LifeMotion } from "@/components/study/midnight-life";
import type { TimeOfDay } from "@/lib/atmosphere";

export type RainIntensity = "off" | "light" | "heavy";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const GLASS_LEFT = 748;
const GLASS_RIGHT = 1260;
const GLASS_BOTTOM = 392;

const LEVELS: Record<Exclude<RainIntensity, "off">, { streaks: number; beads: number; pace: number; wind: number }> = {
  light: { streaks: 59, beads: 12, pace: 0.72, wind: 0.025 },
  // Dense, but each streak stays thin. A few beads cling to the outside of the glass.
  // Streak count +40% vs prior (480 → 672); size/speed/opacity unchanged.
  heavy: { streaks: 672, beads: 20, pace: 1.64, wind: 0.07 },
};

type Drop = {
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  impact: number;
  clinging: boolean;
  stick: boolean;
  alpha: number;
};

export function BedroomRain({
  motion,
  intensity,
  time = "night",
  storm = false,
}: {
  motion: LifeMotion;
  intensity: RainIntensity;
  time?: TimeOfDay;
  storm?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  const stormRef = useRef(storm);
  const intensityRef = useRef(intensity);
  const timeRef = useRef(time);
  motionRef.current = motion;
  stormRef.current = storm;
  intensityRef.current = intensity;
  timeRef.current = time;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (motion === "off") {
      const view = canvas.getContext("2d");
      view?.clearRect(0, 0, canvas.width, canvas.height);
      canvas.dataset.lifeFrames = "0";
      canvas.dataset.lightning = "0";
      return;
    }

    const view = canvas.getContext("2d");
    if (!view) return;
    let stopped = false;
    let handle = 0;

    const image = new Image();
    image.src = "/rooms/rainy-bedroom.jpg";
    void image.decode().then(() => {
      if (stopped) return;
      const mask = buildGlassMask(image);
      if (!mask) return;
      const buffer = document.createElement("canvas");
      buffer.width = IMAGE_W;
      buffer.height = IMAGE_H;
      const pen = buffer.getContext("2d");
      if (!pen) return;

      let mode: RainIntensity = intensityRef.current;
      let drops = mode === "off" ? [] : seedDropsFor(mode, motion === "reduced", false);
      let presence = mode === "off" ? 0 : 0.04;
      let flashAge = -1;
      let bolt: { x: number; y: number }[] | null = null;
      let nextBolt = performance.now() + 6000 + Math.random() * 8000;
      let last = performance.now();
      let frames = 0;

      const resize = () => {
        const parent = canvas.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        canvas.style.width = `${rect.width}px`;
        canvas.style.height = `${rect.height}px`;
      };
      resize();
      const observer = new ResizeObserver(resize);
      if (canvas.parentElement) observer.observe(canvas.parentElement);

      const tick = (now: number) => {
        if (stopped) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const next = intensityRef.current;
        const reduced = motionRef.current === "reduced";
        if (next !== "off" && next !== mode) {
          const entering = mode === "off";
          mode = next;
          drops = seedDropsFor(next, reduced, entering);
        }
        if (next === "off") mode = "off";
        const target = next === "off" ? 0 : 1;
        presence += (target - presence) * Math.min(1, dt * 3.2);
        canvas.dataset.rain = next;
        if (presence < 0.02 && next === "off") {
          pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
          view.setTransform(1, 0, 0, 1, 0, 0);
          view.clearRect(0, 0, canvas.width, canvas.height);
          canvas.dataset.lifeFrames = "0";
          canvas.dataset.lightning = "0";
          handle = requestAnimationFrame(tick);
          return;
        }
        frames += 1;
        canvas.dataset.lifeFrames = String(frames);
        const level = LEVELS[mode === "off" ? "light" : mode];
        const pace = level.pace * (reduced ? 0.5 : 1);
        const heavy = mode === "heavy";

        pen.setTransform(1, 0, 0, 1, 0, 0);
        pen.globalCompositeOperation = "source-over";
        pen.globalAlpha = 1;
        pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
        pen.globalAlpha = presence;
        stepDrops(pen, drops, dt, pace, level.wind, heavy, timeRef.current);

        let pulse = 0;
        if (stormRef.current && !reduced && next !== "off" && now > nextBolt) {
          flashAge = 0;
          bolt = makeBolt();
          const gap = 9000 + Math.random() * 12000;
          nextBolt = now + gap;
        }
        if (flashAge >= 0) {
          flashAge += dt;
          if (flashAge < 0.08) pulse = flashAge / 0.08;
          else if (flashAge < 0.22) pulse = 1 - (flashAge - 0.08) / 0.14;
          else if (flashAge < 0.34) pulse = (flashAge - 0.22) / 0.12;
          else if (flashAge < 0.8) pulse = 1 - (flashAge - 0.34) / 0.46;
          else {
            flashAge = -1;
            bolt = null;
          }
          if (pulse > 0) drawLightning(pen, pulse * presence, bolt);
        }
        pen.globalAlpha = 1;
        pen.globalCompositeOperation = "destination-in";
        pen.drawImage(mask, 0, 0);
        canvas.dataset.lightning = pulse > 0.2 ? "1" : "0";

        const dpr = canvas.width / Math.max(1, canvas.clientWidth);
        const boxW = canvas.width / dpr;
        const boxH = canvas.height / dpr;
        const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
        const renderedW = IMAGE_W * scale;
        const renderedH = IMAGE_H * scale;
        const offsetX = boxW * 0.5 - renderedW * 0.5;
        const offsetY = boxH * 0.6 - renderedH * 0.6;
        view.setTransform(dpr, 0, 0, dpr, 0, 0);
        view.clearRect(0, 0, boxW, boxH);
        view.drawImage(buffer, offsetX, offsetY, renderedW, renderedH);
        handle = requestAnimationFrame(tick);
      };
      handle = requestAnimationFrame(tick);

      const stop = () => {
        stopped = true;
        cancelAnimationFrame(handle);
        observer.disconnect();
      };
      cleanup = stop;
    }).catch(() => {
      canvas.dataset.lifeFrames = "0";
    });

    let cleanup = () => {
      stopped = true;
    };
    return () => {
      stopped = true;
      cleanup();
    };
  }, [motion]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 z-[1] ${time === "night" ? "mix-blend-screen" : ""}`}
      aria-hidden
      data-life="rainy-bedroom"
      data-rain={intensity}
      data-motion={motion}
    />
  );
}

function seedDropsFor(intensity: Exclude<RainIntensity, "off">, reduced: boolean, fromTop: boolean) {
  const level = LEVELS[intensity];
  const scale = reduced ? 0.4 : 1;
  return seedDrops(Math.round(level.streaks * scale), Math.round(level.beads * scale), fromTop, intensity === "heavy");
}

function seedDrops(streaks: number, beads: number, fromTop = false, heavy = false) {
  const drops: Drop[] = [];
  for (let i = 0; i < streaks; i += 1) {
    const drop = makeDrop(false, heavy);
    if (fromTop) drop.y = -Math.random() * GLASS_BOTTOM;
    drops.push(drop);
  }
  for (let i = 0; i < beads; i += 1) {
    const drop = makeDrop(true, heavy);
    drop.y = fromTop ? -Math.random() * GLASS_BOTTOM * 0.45 : GLASS_BOTTOM * Math.random();
    drops.push(drop);
  }
  return drops;
}

function makeDrop(clinging: boolean, heavy = false): Drop {
  const span = GLASS_RIGHT - GLASS_LEFT;
  const x = heavy ? GLASS_LEFT + 10 + Math.random() * (span - 20) : GLASS_LEFT + Math.random() * span;
  if (heavy && clinging) {
    return {
      x,
      y: Math.random() * GLASS_BOTTOM,
      speed: 18 + Math.random() * 22,
      length: 5 + Math.random() * 6,
      width: 1.05 + Math.random() * 0.85,
      impact: 50 + Math.random() * (GLASS_BOTTOM - 90),
      clinging,
      stick: false,
      alpha: 0.22 + Math.random() * 0.16,
    };
  }
  if (heavy) {
    const roll = Math.random();
    const far = roll < 0.68;
    const mid = roll < 0.92;
    return {
      x,
      y: Math.random() * GLASS_BOTTOM,
      speed: far ? 260 + Math.random() * 140 : mid ? 200 + Math.random() * 80 : 150 + Math.random() * 60,
      length: far ? 20 + Math.random() * 12 : mid ? 32 + Math.random() * 14 : 46 + Math.random() * 16,
      width: far ? 0.72 + Math.random() * 0.2 : mid ? 0.9 + Math.random() * 0.22 : 1.1 + Math.random() * 0.28,
      impact: 50 + Math.random() * (GLASS_BOTTOM - 90),
      clinging: false,
      stick: Math.random() < 0.12,
      alpha: far ? 0.2 + Math.random() * 0.1 : mid ? 0.32 + Math.random() * 0.1 : 0.44 + Math.random() * 0.12,
    };
  }
  return {
    x,
    y: Math.random() * GLASS_BOTTOM,
    speed: clinging ? 26 + Math.random() * 32 : 140 + Math.random() * 150,
    length: clinging ? 7 + Math.random() * 9 : 8 + Math.random() * 12,
    width: clinging ? 2.4 + Math.random() * 2.1 : Math.random() > 0.85 ? 0.95 : 0.5,
    impact: 50 + Math.random() * (GLASS_BOTTOM - 90),
    clinging,
    stick: Math.random() < 0.38,
    alpha: clinging ? 0.42 + Math.random() * 0.2 : 0.4 + Math.random() * 0.18,
  };
}

function stepDrops(pen: CanvasRenderingContext2D, drops: Drop[], dt: number, pace: number, wind: number, heavy: boolean, time: TimeOfDay) {
  for (const drop of drops) {
    const falling = !heavy && wind > 0.08 && !drop.clinging;
    const length = drop.length * (falling ? 1.55 : 1);
    const drift = drop.clinging ? Math.sin(drop.y * 0.06 + drop.impact) * (heavy ? 2.2 : 5) : length * wind;
    const crawl = drop.clinging ? dt * (heavy ? 0.85 : pace > 1.2 ? 1.2 : 0.95) : dt * pace;
    drop.y += drop.speed * crawl;
    drop.x += drop.clinging ? drift * dt * 0.35 : drop.speed * dt * pace * (heavy ? 0.012 : wind);
    if (heavy && !drop.clinging) {
      drop.x = Math.min(GLASS_RIGHT - 8, Math.max(GLASS_LEFT + 8, drop.x));
    }
    if (!drop.clinging && drop.stick && drop.y > drop.impact && drop.impact < GLASS_BOTTOM - 12) {
      drop.clinging = true;
      if (heavy) {
        drop.speed = 18 + Math.random() * 22;
        drop.length = 5 + Math.random() * 6;
        drop.width = 1.05 + Math.random() * 0.85;
        drop.alpha = 0.22 + Math.random() * 0.16;
      } else {
        drop.speed = 26 + Math.random() * 32;
        drop.length = 7 + Math.random() * 9;
        drop.width = 2.4 + Math.random() * 2.1;
        drop.alpha = 0.38 + Math.random() * 0.22;
      }
    }
    if (drop.clinging && drop.y > GLASS_BOTTOM) {
      drop.x = GLASS_LEFT + 10 + Math.random() * (GLASS_RIGHT - GLASS_LEFT - 20);
      drop.y = -Math.random() * 24;
      drop.speed = heavy ? 18 + Math.random() * 22 : 26 + Math.random() * 32;
    } else if (!drop.clinging && (drop.y - length > GLASS_BOTTOM || drop.x > GLASS_RIGHT || drop.x < GLASS_LEFT - 8)) {
      const next = makeDrop(false, heavy);
      drop.x = next.x;
      drop.y = -Math.random() * 40;
      drop.speed = next.speed;
      drop.length = next.length;
      drop.width = next.width;
      drop.impact = next.impact;
      drop.clinging = false;
      drop.stick = next.stick;
      drop.alpha = next.alpha;
    }
    if (drop.clinging) {
      drawGlassDrop(pen, drop.x, drop.y, drop.width * (heavy ? 0.55 : 0.62), length * 0.85, drop.alpha, drift * 0.08);
      continue;
    }
    if (heavy) {
      drawSheetStreak(pen, drop.x, drop.y, length, wind, drop.width, drop.alpha, time);
      continue;
    }
    const x2 = drop.x + length * wind;
    const y1 = drop.y - length;
    const shade = pen.createLinearGradient(drop.x, y1, x2, drop.y);
    const night = time === "night";
    const head = night ? `rgba(226, 234, 242, ${drop.alpha})` : time === "day" ? `rgba(26, 38, 54, ${Math.min(0.82, drop.alpha + 0.12)})` : `rgba(46, 40, 52, ${Math.min(0.78, drop.alpha + 0.06)})`;
    const mid = night ? `rgba(206, 218, 228, ${drop.alpha * 0.5})` : time === "day" ? `rgba(36, 48, 64, ${drop.alpha * 0.4})` : `rgba(64, 56, 66, ${drop.alpha * 0.4})`;
    shade.addColorStop(0, night ? "rgba(210, 220, 230, 0)" : "rgba(20, 28, 40, 0)");
    shade.addColorStop(0.55, mid);
    shade.addColorStop(1, head);
    pen.strokeStyle = shade;
    pen.lineCap = "round";
    pen.lineWidth = drop.width + 0.28;
    pen.beginPath();
    pen.moveTo(drop.x, y1);
    pen.lineTo(x2, drop.y);
    pen.stroke();
    pen.lineWidth = drop.width;
    pen.beginPath();
    pen.moveTo(drop.x, y1);
    pen.lineTo(x2, drop.y);
    pen.stroke();
  }
}

/** A falling streak outside the glass: faded tail, brighter head, one shared slant. */
function drawSheetStreak(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  slant: number,
  width: number,
  alpha: number,
  time: TimeOfDay,
) {
  const lean = slant + Math.sin(x * 0.17) * 0.015;
  const x2 = x + length * lean;
  const y1 = y - length;
  const shade = pen.createLinearGradient(x, y1, x2, y);
  const night = time === "night";
  const body = night ? "168, 186, 202" : time === "day" ? "24, 36, 52" : "48, 42, 56";
  shade.addColorStop(0, `rgba(${body}, 0)`);
  shade.addColorStop(0.22, `rgba(${body}, ${alpha * 0.2})`);
  shade.addColorStop(0.58, `rgba(${body}, ${alpha * (night ? 0.7 : 0.85)})`);
  shade.addColorStop(0.86, `rgba(${body}, ${alpha * 0.32})`);
  shade.addColorStop(1, `rgba(${body}, 0)`);
  pen.strokeStyle = shade;
  pen.lineCap = "butt";
  pen.lineWidth = width;
  pen.beginPath();
  pen.moveTo(x, y1);
  pen.lineTo(x2, y);
  pen.stroke();
}

function drawLightning(pen: CanvasRenderingContext2D, amount: number, bolt: { x: number; y: number }[] | null) {
  pen.fillStyle = `rgba(186, 210, 255, ${Math.min(0.85, amount) * 0.34})`;
  pen.fillRect(GLASS_LEFT, 0, GLASS_RIGHT - GLASS_LEFT, GLASS_BOTTOM);
  if (!bolt) return;
  pen.strokeStyle = `rgba(244, 248, 255, ${Math.min(1, amount)})`;
  pen.lineWidth = 2;
  pen.beginPath();
  bolt.forEach((point, index) => {
    if (index === 0) pen.moveTo(point.x, point.y);
    else pen.lineTo(point.x, point.y);
  });
  pen.stroke();
}

function makeBolt() {
  const points: { x: number; y: number }[] = [];
  let x = GLASS_LEFT + (GLASS_RIGHT - GLASS_LEFT) * (0.2 + Math.random() * 0.6);
  let y = 8;
  points.push({ x, y });
  while (y < GLASS_BOTTOM - 20) {
    y += 22 + Math.random() * 28;
    x += (Math.random() - 0.5) * 36;
    x = Math.min(GLASS_RIGHT - 8, Math.max(GLASS_LEFT + 8, x));
    points.push({ x, y });
  }
  return points;
}

function buildGlassMask(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const frame = context.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const source = frame.data;
  const glass = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      const offset = index * 4;
      if (isGlass(source[offset], source[offset + 1], source[offset + 2], x, y)) glass[index] = 1;
    }
  }
  // Pull the mask in from the mullions and the sill so a streak cannot sit on the frame.
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Uint8Array(glass);
    for (let y = 1; y < IMAGE_H - 1; y += 1) {
      for (let x = 1; x < IMAGE_W - 1; x += 1) {
        const index = y * IMAGE_W + x;
        if (!glass[index]) continue;
        if (!glass[index - 1] || !glass[index + 1] || !glass[index - IMAGE_W] || !glass[index + IMAGE_W]) next[index] = 0;
      }
    }
    glass.set(next);
  }
  const masked = context.createImageData(IMAGE_W, IMAGE_H);
  for (let index = 0; index < glass.length; index += 1) {
    const offset = index * 4;
    masked.data[offset] = 255;
    masked.data[offset + 1] = 255;
    masked.data[offset + 2] = 255;
    masked.data[offset + 3] = glass[index] ? 255 : 0;
  }
  context.putImageData(masked, 0, 0);
  return canvas;
}

function isGlass(red: number, green: number, blue: number, x: number, y: number) {
  return x > GLASS_LEFT && y < GLASS_BOTTOM && blue > 40 && blue > red + 15 && blue > green + 6 && red < 120 && green < 140 && !(green > red + 20 && green > 50);
}
