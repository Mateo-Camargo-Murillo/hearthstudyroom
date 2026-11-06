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
  const wobble = reduced ? 0.28 : 1;
  for (const flame of FLAMES) {
    const seed = flame.seed;
    const flutter = Math.sin(time * 8.4 + seed) * 0.55 + Math.sin(time * 15.7 + seed * 1.8) * 0.3 + Math.sin(time * 2.6 + seed * 0.45) * 0.15;
    const lean = (Math.sin(time * 2.2 + seed) * 1.7 + Math.sin(time * 5.1 + seed * 2.2) * 0.65) * flame.scale * wobble;
    const rise = 15.5 * flame.scale * (1 + flutter * 0.14 * wobble);
    const breath = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(time * 6.4 + seed));
    const glow = (reduced ? 0.1 : 0.15) * breath;
    const radius = 20 * flame.scale * (0.94 + 0.06 * breath);
    const light = pen.createRadialGradient(flame.x, flame.y + 3, 0, flame.x, flame.y + 5, radius);
    light.addColorStop(0, `rgba(255, 204, 130, ${glow})`);
    light.addColorStop(0.4, `rgba(255, 150, 48, ${glow * 0.32})`);
    light.addColorStop(1, "rgba(255, 90, 20, 0)");
    pen.fillStyle = light;
    pen.beginPath();
    pen.arc(flame.x, flame.y + 4, radius, 0, Math.PI * 2);
    pen.fill();

    pen.save();
    pen.translate(flame.x, flame.y);
    // The wick stays put. Only the tongue bends.
    fillTongue(pen, rise * 1.04, lean, 4.6 * flame.scale, breath, [
      [0, "rgba(80, 150, 255, 0.22)"],
      [0.16, "rgba(255, 132, 36, 0.5)"],
      [0.55, "rgba(255, 176, 64, 0.42)"],
      [1, "rgba(255, 120, 40, 0.02)"],
    ]);
    fillTongue(pen, rise * 0.72, lean * 0.45, 2.15 * flame.scale, breath, [
      [0, "rgba(255, 214, 140, 0.2)"],
      [0.4, "rgba(255, 236, 186, 0.9)"],
      [1, "rgba(255, 248, 230, 0.08)"],
    ]);
    fillTongue(pen, rise * 0.38, lean * 0.18, 1.05 * flame.scale, breath, [
      [0, "rgba(255, 250, 236, 0.35)"],
      [0.55, `rgba(255, 253, 246, ${0.82 * breath})`],
      [1, "rgba(255, 244, 220, 0)"],
    ]);
    pen.beginPath();
    pen.ellipse(lean * 0.04, 0.6, 1.35 * flame.scale, 1.7 * flame.scale, lean * 0.04, 0, Math.PI * 2);
    pen.fillStyle = `rgba(186, 214, 255, ${0.34 * breath})`;
    pen.fill();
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
