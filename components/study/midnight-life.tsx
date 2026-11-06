"use client";

import { useEffect, useRef } from "react";

export type LifeMotion = "on" | "off" | "reduced";

const IMAGE_W = 1280;
const IMAGE_H = 720;

type WindowPane = { x0: number; x1: number; y0: number; y1: number };

/** Glass openings measured on public/rooms/midnight-library.jpg, in image pixels. */
const PANES: WindowPane[] = [
  { x0: 108, x1: 248, y0: 8, y1: 368 },
  { x0: 336, x1: 460, y0: 12, y1: 430 },
  { x0: 658, x1: 742, y0: 48, y1: 376 },
];

/** Candle flames measured on the same painting. Size is relative to a ~16px flame. */
const FLAMES: { x: number; y: number; scale: number; seed: number }[] = [
  { x: 310, y: 248, scale: 0.85, seed: 1.2 },
  { x: 330, y: 252, scale: 0.8, seed: 2.4 },
  { x: 566, y: 266, scale: 0.8, seed: 3.1 },
  { x: 584, y: 274, scale: 0.78, seed: 4.6 },
  { x: 760, y: 304, scale: 0.72, seed: 5.2 },
  { x: 1072, y: 208, scale: 0.42, seed: 6.4 },
  { x: 580, y: 404, scale: 0.62, seed: 7.1 },
  { x: 1000, y: 378, scale: 0.5, seed: 8.3 },
  { x: 1016, y: 378, scale: 0.5, seed: 9.5 },
  { x: 679, y: 392, scale: 0.38, seed: 10.2 },
  { x: 702, y: 382, scale: 0.4, seed: 11.4 },
];

type Drop = {
  pane: number;
  x: number;
  y: number;
  speed: number;
  length: number;
  width: number;
  glass: boolean;
};

export function MidnightLibraryLife({ motion }: { motion: LifeMotion }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;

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
    const buffer = document.createElement("canvas");
    buffer.width = IMAGE_W;
    buffer.height = IMAGE_H;
    const pen = buffer.getContext("2d");
    if (!pen) return;

    const drops = seedDrops();
    let flashAge = -1;
    let bolt: { pane: number; points: { x: number; y: number }[] } | null = null;
    let nextBolt = performance.now() + 5000 + Math.random() * 7000;
    let last = performance.now();
    let frames = 0;
    let stopped = false;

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
      const mode = motionRef.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frames += 1;
      canvas.dataset.lifeFrames = String(frames);

      pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
      const reduced = mode === "reduced";
      stepRain(pen, drops, dt, reduced);
      stepFlames(pen, now / 1000, reduced);
      if (!reduced && now > nextBolt) {
        flashAge = 0;
        bolt = makeBolt(Math.floor(Math.random() * PANES.length));
        nextBolt = now + 9000 + Math.random() * 11000;
      }
      let pulse = 0;
      if (flashAge >= 0) {
        flashAge += dt;
        if (flashAge < 0.1) pulse = flashAge / 0.1;
        else if (flashAge < 0.24) pulse = 1 - (flashAge - 0.1) / 0.14;
        else if (flashAge < 0.36) pulse = (flashAge - 0.24) / 0.12;
        else if (flashAge < 0.9) pulse = 1 - (flashAge - 0.36) / 0.54;
        else {
          flashAge = -1;
          bolt = null;
        }
        if (pulse > 0) drawLightning(pen, pulse, bolt);
      }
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
      requestAnimationFrame(tick);
    };
    const handle = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [motion]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1] mix-blend-screen" aria-hidden data-life="midnight-library" data-motion={motion} />;
}

function seedDrops() {
  const drops: Drop[] = [];
  PANES.forEach((pane, index) => {
    const height = pane.y1 - pane.y0;
    for (let i = 0; i < 70; i += 1) {
      drops.push({
        pane: index,
        x: pane.x0 + Math.random() * (pane.x1 - pane.x0),
        y: pane.y0 + Math.random() * height,
        speed: 520 + Math.random() * 640,
        length: 10 + Math.random() * 22,
        width: Math.random() > 0.82 ? 1.4 : 0.7,
        glass: false,
      });
    }
    for (let i = 0; i < 16; i += 1) {
      drops.push({
        pane: index,
        x: pane.x0 + Math.random() * (pane.x1 - pane.x0),
        y: pane.y0 + Math.random() * height,
        speed: 70 + Math.random() * 80,
        length: 8 + Math.random() * 10,
        width: 1.6,
        glass: true,
      });
    }
  });
  return drops;
}

function stepRain(pen: CanvasRenderingContext2D, drops: Drop[], dt: number, reduced: boolean) {
  const pace = reduced ? 0.45 : 1;
  for (const drop of drops) {
    if (reduced && !drop.glass && drop.speed > 800) continue;
    const pane = PANES[drop.pane];
    drop.y += drop.speed * dt * pace;
    drop.x += drop.speed * dt * 0.04;
    if (drop.y - drop.length > pane.y1 || drop.x > pane.x1) {
      drop.y = pane.y0 - Math.random() * 40;
      drop.x = pane.x0 + Math.random() * (pane.x1 - pane.x0);
    }
  }
  PANES.forEach((pane, index) => {
    pen.save();
    clipPane(pen, pane);
    for (const drop of drops) {
      if (drop.pane !== index) continue;
      if (reduced && !drop.glass && drop.speed > 800) continue;
      if (drop.glass) {
        const head = Math.max(pane.y0, drop.y);
        pen.strokeStyle = "rgba(214, 228, 242, 0.55)";
        pen.lineWidth = drop.width;
        pen.beginPath();
        pen.moveTo(drop.x, head - drop.length);
        pen.lineTo(drop.x + 1.2, head);
        pen.stroke();
      pen.fillStyle = "rgba(236, 244, 252, 0.95)";
      pen.beginPath();
      pen.ellipse(drop.x + 1.2, head, 2.1, 3.2, 0.2, 0, Math.PI * 2);
      pen.fill();
      } else {
        pen.strokeStyle = "rgba(226, 236, 248, 0.72)";
        pen.lineWidth = drop.width;
        pen.beginPath();
        pen.moveTo(drop.x, drop.y - drop.length);
        pen.lineTo(drop.x + drop.length * 0.08, drop.y);
        pen.stroke();
      }
    }
    pen.restore();
  });
}

function stepFlames(pen: CanvasRenderingContext2D, time: number, reduced: boolean) {
  for (const flame of FLAMES) {
    const wobble = reduced ? 0.22 : 1;
    const sway = Math.sin(time * 6.5 + flame.seed) * 2.2 * wobble + Math.sin(time * 14 + flame.seed * 2) * 1.1 * wobble;
    const rise = 16 * flame.scale * (1 + Math.sin(time * 11 + flame.seed) * 0.22 * wobble + Math.sin(time * 23 + flame.seed) * 0.1 * wobble);
    const glow = 0.2 + (reduced ? 0.03 : 0.12) * (0.5 + 0.5 * Math.sin(time * 8 + flame.seed));
    const radius = 26 * flame.scale;
    const light = pen.createRadialGradient(flame.x, flame.y + 6, 0, flame.x, flame.y + 8, radius);
    light.addColorStop(0, `rgba(255, 186, 90, ${glow})`);
    light.addColorStop(0.55, `rgba(255, 120, 30, ${glow * 0.35})`);
    light.addColorStop(1, "rgba(255, 80, 0, 0)");
    pen.fillStyle = light;
    pen.beginPath();
    pen.arc(flame.x, flame.y + 8, radius, 0, Math.PI * 2);
    pen.fill();

    pen.save();
    pen.translate(flame.x + sway, flame.y);
    pen.beginPath();
    pen.moveTo(0, 4);
    pen.bezierCurveTo(-6 * flame.scale, -2, -3 * flame.scale + sway * 0.2, -rise * 0.55, sway * 0.35, -rise);
    pen.bezierCurveTo(4 * flame.scale, -rise * 0.62, 5 * flame.scale, -1, 0, 4);
    const body = pen.createLinearGradient(0, 4, 0, -rise);
    body.addColorStop(0, "rgba(255, 92, 18, 0.2)");
    body.addColorStop(0.35, "rgba(255, 168, 48, 0.95)");
    body.addColorStop(1, "rgba(255, 244, 210, 0.95)");
    pen.fillStyle = body;
    pen.fill();
    pen.restore();
  }
}

function drawLightning(pen: CanvasRenderingContext2D, amount: number, bolt: { pane: number; points: { x: number; y: number }[] } | null) {
  const alpha = Math.min(0.85, amount);
  for (const pane of PANES) {
    pen.save();
    clipPane(pen, pane);
    pen.fillStyle = `rgba(186, 210, 255, ${alpha * 0.32})`;
    pen.fillRect(pane.x0, pane.y0, pane.x1 - pane.x0, pane.y1 - pane.y0);
    pen.restore();
  }
  if (!bolt) return;
  pen.save();
  clipPane(pen, PANES[bolt.pane]);
  pen.strokeStyle = `rgba(244, 248, 255, ${alpha})`;
  pen.lineWidth = 2;
  pen.beginPath();
  bolt.points.forEach((point, index) => {
    if (index === 0) pen.moveTo(point.x, point.y);
    else pen.lineTo(point.x, point.y);
  });
  pen.stroke();
  pen.restore();
}

function makeBolt(paneIndex: number) {
  const pane = PANES[paneIndex];
  const points: { x: number; y: number }[] = [];
  let x = pane.x0 + (pane.x1 - pane.x0) * (0.3 + Math.random() * 0.4);
  let y = pane.y0 + 8;
  points.push({ x, y });
  while (y < pane.y1 - 16) {
    y += 18 + Math.random() * 22;
    x += (Math.random() - 0.5) * 28;
    x = Math.min(pane.x1 - 6, Math.max(pane.x0 + 6, x));
    points.push({ x, y });
  }
  return { pane: paneIndex, points };
}

function clipPane(pen: CanvasRenderingContext2D, pane: WindowPane) {
  const width = pane.x1 - pane.x0;
  const arch = width * 0.62;
  pen.beginPath();
  pen.moveTo(pane.x0, pane.y1);
  pen.lineTo(pane.x0, pane.y0 + arch);
  pen.quadraticCurveTo(pane.x0, pane.y0, pane.x0 + width / 2, pane.y0);
  pen.quadraticCurveTo(pane.x1, pane.y0, pane.x1, pane.y0 + arch);
  pen.lineTo(pane.x1, pane.y1);
  pen.closePath();
  pen.clip();
}
