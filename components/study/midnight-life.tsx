"use client";

import { useEffect, useRef } from "react";

export type LifeMotion = "on" | "off" | "reduced";

const IMAGE_W = 1280;
const IMAGE_H = 720;

/** One flame per candle. y is the wick, on public/rooms/midnight-library.jpg. */
const FLAMES: { x: number; y: number; scale: number; seed: number }[] = [
  { x: 312, y: 262, scale: 0.62, seed: 1.2 },
  { x: 329, y: 264, scale: 0.5, seed: 2.4 },
  { x: 567, y: 284, scale: 0.52, seed: 3.1 },
  { x: 583, y: 285, scale: 0.48, seed: 4.6 },
  { x: 763, y: 316, scale: 0.42, seed: 5.2 },
  { x: 1072, y: 222, scale: 0.32, seed: 6.4 },
  { x: 579, y: 417, scale: 0.4, seed: 7.1 },
  { x: 1000, y: 396, scale: 0.48, seed: 8.3 },
  { x: 1014, y: 396, scale: 0.48, seed: 9.5 },
  { x: 679, y: 404, scale: 0.3, seed: 10.2 },
  { x: 702, y: 400, scale: 0.32, seed: 11.4 },
];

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
      frames += 1;
      canvas.dataset.lifeFrames = String(frames);

      pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
      const reduced = mode === "reduced";
      stepFlames(pen, now / 1000, reduced);
      canvas.dataset.lightning = "0";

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

function stepFlames(pen: CanvasRenderingContext2D, time: number, reduced: boolean) {
  const wobble = reduced ? 0.28 : 1;
  for (const flame of FLAMES) {
    const seed = flame.seed;
    const flutter = Math.sin(time * 8.4 + seed) * 0.55 + Math.sin(time * 15.7 + seed * 1.8) * 0.3 + Math.sin(time * 2.6 + seed * 0.45) * 0.15;
    const lean = (Math.sin(time * 2.2 + seed) * 1.15 + Math.sin(time * 5.1 + seed * 2.2) * 0.4) * flame.scale * wobble;
    const rise = 14 * flame.scale * (1 + flutter * 0.1 * wobble);
    const breath = 0.9 + 0.1 * (0.5 + 0.5 * Math.sin(time * 6.4 + seed));
    const glow = (reduced ? 0.08 : 0.12) * breath;
    const radius = 14 * flame.scale;
    const light = pen.createRadialGradient(flame.x, flame.y - rise * 0.35, 0, flame.x, flame.y - rise * 0.2, radius);
    light.addColorStop(0, `rgba(255, 196, 110, ${glow})`);
    light.addColorStop(1, "rgba(255, 120, 30, 0)");
    pen.fillStyle = light;
    pen.beginPath();
    pen.arc(flame.x, flame.y - rise * 0.3, radius, 0, Math.PI * 2);
    pen.fill();

    pen.save();
    pen.translate(flame.x, flame.y);
    // One silhouette. Inner layers share the outer tip instead of growing a second tongue.
    fillTongue(pen, rise, lean, 3.4 * flame.scale, breath, [
      [0, "rgba(170, 205, 255, 0.28)"],
      [0.14, "rgba(255, 128, 32, 0.55)"],
      [0.62, "rgba(255, 186, 70, 0.4)"],
      [1, "rgba(255, 150, 40, 0)"],
    ]);
    fillTongue(pen, rise * 0.68, lean * 0.68, 1.45 * flame.scale, breath, [
      [0, "rgba(255, 220, 150, 0.15)"],
      [0.45, "rgba(255, 244, 210, 0.92)"],
      [1, "rgba(255, 250, 236, 0)"],
    ]);
    pen.restore();
  }
}

function fillTongue(
  pen: CanvasRenderingContext2D,
  rise: number,
  lean: number,
  width: number,
  breath: number,
  stops: Array<[number, string]>,
) {
  const w = width * (0.94 + 0.06 * breath);
  pen.beginPath();
  pen.moveTo(0, 1.6);
  pen.bezierCurveTo(-w, -rise * 0.04, -w * 0.35 + lean * 0.25, -rise * 0.5, lean * 0.82, -rise);
  pen.bezierCurveTo(w * 0.2 + lean * 0.5, -rise * 0.58, w * 0.82, -rise * 0.05, 0, 1.6);
  pen.closePath();
  const body = pen.createLinearGradient(lean * 0.2, 2, lean * 0.7, -rise);
  for (const [offset, color] of stops) body.addColorStop(offset, color);
  pen.fillStyle = body;
  pen.fill();
}
