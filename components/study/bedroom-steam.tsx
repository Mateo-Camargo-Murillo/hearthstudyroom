"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const CUP_X = 842;
const CUP_Y = 500;

type Wisp = {
  x: number;
  y: number;
  age: number;
  life: number;
  rise: number;
  sway: number;
  phase: number;
  size: number;
};

export function BedroomSteam({ motion }: { motion: LifeMotion }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (motion === "off") {
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      canvas.dataset.lifeFrames = "0";
      return;
    }
    const view = canvas.getContext("2d");
    if (!view) return;

    const reduced = motion === "reduced";
    const wisps = Array.from({ length: reduced ? 6 : 14 }, () => makeWisp(Math.random()));
    const buffer = document.createElement("canvas");
    buffer.width = IMAGE_W;
    buffer.height = IMAGE_H;
    const pen = buffer.getContext("2d");
    if (!pen) return;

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
      frames += 1;
      canvas.dataset.lifeFrames = String(frames);
      const pace = motionRef.current === "reduced" ? 0.45 : 1;
      pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
      drawMouth(pen, now / 1000);
      for (const wisp of wisps) {
        wisp.age += dt * pace;
        if (wisp.age >= wisp.life) resetWisp(wisp);
        drawWisp(pen, wisp);
      }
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

    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [motion]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[2]" aria-hidden data-life="bedroom-steam" data-motion={motion} />;
}

function makeWisp(ageRatio: number): Wisp {
  const wisp = {
    x: 0,
    y: 0,
    age: 0,
    life: 1,
    rise: 1,
    sway: 1,
    phase: 0,
    size: 1,
  };
  resetWisp(wisp);
  wisp.age = wisp.life * ageRatio;
  return wisp;
}

function resetWisp(wisp: Wisp) {
  wisp.x = CUP_X - 7 + Math.random() * 14;
  wisp.y = CUP_Y + Math.random() * 3;
  wisp.age = 0;
  wisp.life = 7 + Math.random() * 5;
  wisp.rise = 42 + Math.random() * 34;
  wisp.sway = 5 + Math.random() * 7;
  wisp.phase = Math.random() * Math.PI * 2;
  wisp.size = 3.5 + Math.random() * 3.2;
}

function driftAt(wisp: Wisp, progress: number) {
  const spread = progress * progress;
  return Math.sin(wisp.phase + progress * 2.1) * wisp.sway * spread
    + Math.sin(wisp.phase * 0.37 + progress * 5.4) * 1.8 * spread;
}

function drawMouth(pen: CanvasRenderingContext2D, time: number) {
  const pulse = 0.82 + Math.sin(time * 0.8) * 0.18;
  const haze = pen.createRadialGradient(CUP_X, CUP_Y - 2, 1, CUP_X, CUP_Y - 8, 20);
  haze.addColorStop(0, `rgba(214, 200, 182, ${0.07 * pulse})`);
  haze.addColorStop(0.45, `rgba(198, 184, 166, ${0.028 * pulse})`);
  haze.addColorStop(1, "rgba(186, 172, 156, 0)");
  pen.fillStyle = haze;
  pen.beginPath();
  pen.ellipse(CUP_X, CUP_Y - 4, 15, 5.5, 0, 0, Math.PI * 2);
  pen.fill();
}

function drawWisp(pen: CanvasRenderingContext2D, wisp: Wisp) {
  const progress = wisp.age / wisp.life;
  if (progress <= 0 || progress >= 1) return;
  for (let step = 0; step < 4; step += 1) {
    const sample = progress - step * 0.055;
    if (sample <= 0.02) continue;
    const lift = 1 - (1 - sample) ** 1.45;
    const x = wisp.x + driftAt(wisp, sample);
    const y = wisp.y - wisp.rise * lift;
    const appear = Math.min(1, sample / 0.14);
    const fade = appear * (1 - sample) ** 1.25;
    const alpha = fade * 0.062 * (1 - step * 0.16);
    const radius = wisp.size * (0.62 + lift * lift * 2.3) * (1 + step * 0.14);
    const haze = pen.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, `rgba(220, 208, 190, ${alpha})`);
    haze.addColorStop(0.5, `rgba(196, 184, 168, ${alpha * 0.32})`);
    haze.addColorStop(1, "rgba(176, 164, 150, 0)");
    pen.fillStyle = haze;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  }
}
