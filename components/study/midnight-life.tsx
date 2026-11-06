"use client";

import { useEffect, useRef } from "react";

export type LifeMotion = "on" | "off" | "reduced";

const IMAGE_W = 1280;
const IMAGE_H = 720;

/** Candle flames measured on public/rooms/midnight-library.jpg. Size is relative to a ~16px flame. */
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
  for (const flame of FLAMES) {
    const wobble = reduced ? 0.22 : 1;
    const sway = Math.sin(time * 6.5 + flame.seed) * 2.2 * wobble + Math.sin(time * 14 + flame.seed * 2) * 1.1 * wobble;
    const rise = 16 * flame.scale * (1 + Math.sin(time * 11 + flame.seed) * 0.22 * wobble + Math.sin(time * 23 + flame.seed) * 0.1 * wobble);
    const glow = 0.12 + (reduced ? 0.02 : 0.08) * (0.5 + 0.5 * Math.sin(time * 8 + flame.seed));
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
    body.addColorStop(0, "rgba(255, 96, 24, 0.18)");
    body.addColorStop(0.4, "rgba(255, 154, 42, 0.62)");
    body.addColorStop(1, "rgba(255, 228, 186, 0.48)");
    pen.fillStyle = body;
    pen.fill();
    pen.restore();
  }
}
