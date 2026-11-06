"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const CUP_X = 842;
const CUP_Y = 508;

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

export function BedroomSteam({ motion, active = true }: { motion: LifeMotion; active?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  const activeRef = useRef(active);
  motionRef.current = motion;
  activeRef.current = active;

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
    const wisps = Array.from({ length: reduced ? 4 : 8 }, () => makeWisp(Math.random()));
    const buffer = document.createElement("canvas");
    buffer.width = IMAGE_W;
    buffer.height = IMAGE_H;
    const pen = buffer.getContext("2d");
    if (!pen) return;

    let stopped = false;
    let last = performance.now();
    let frames = 0;
    let handle = 0;
    let presence = activeRef.current ? 0.04 : 0;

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
      const running = activeRef.current && motionRef.current !== "off";
      presence += ((running ? 1 : 0) - presence) * Math.min(1, dt * 2.6);
      canvas.dataset.active = running ? "1" : "0";
      if (presence < 0.02 && !running) {
        pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
        view.setTransform(1, 0, 0, 1, 0, 0);
        view.clearRect(0, 0, canvas.width, canvas.height);
        canvas.dataset.lifeFrames = "0";
        handle = requestAnimationFrame(tick);
        return;
      }
      frames += 1;
      canvas.dataset.lifeFrames = String(frames);
      const pace = motionRef.current === "reduced" ? 0.55 : 1;
      pen.clearRect(0, 0, IMAGE_W, IMAGE_H);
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
      view.globalAlpha = presence;
      view.drawImage(buffer, offsetX, offsetY, renderedW, renderedH);
      view.globalAlpha = 1;
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [motion]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[2]" aria-hidden data-life="bedroom-steam" data-motion={motion} data-active={active ? "1" : "0"} />;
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
  wisp.x = CUP_X - 8 + Math.random() * 16;
  wisp.y = CUP_Y + Math.random() * 4;
  wisp.age = 0;
  wisp.life = 6.5 + Math.random() * 4.5;
  wisp.rise = 48 + Math.random() * 26;
  wisp.sway = 4 + Math.random() * 5;
  wisp.phase = Math.random() * Math.PI * 2;
  wisp.size = 4 + Math.random() * 3.5;
}

function driftAt(wisp: Wisp, progress: number) {
  return Math.sin(wisp.phase + progress * 1.6) * wisp.sway * progress
    + Math.sin(wisp.phase * 0.41 + progress * 4.2) * wisp.sway * 0.28 * progress;
}

function drawWisp(pen: CanvasRenderingContext2D, wisp: Wisp) {
  const progress = wisp.age / wisp.life;
  if (progress <= 0 || progress >= 1) return;
  for (let step = 0; step < 3; step += 1) {
    const sample = progress - step * 0.07;
    if (sample <= 0) continue;
    const rise = wisp.rise * (1 - (1 - sample) ** 1.6);
    const x = wisp.x + driftAt(wisp, sample);
    const y = wisp.y - rise;
    const fade = Math.sin(Math.min(1, sample) * Math.PI);
    const alpha = fade * fade * 0.085 * (1 - step * 0.22);
    const radius = wisp.size * (0.85 + sample * 2.1) * (1 + step * 0.18);
    const haze = pen.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, `rgba(214, 206, 194, ${alpha})`);
    haze.addColorStop(0.55, `rgba(186, 176, 162, ${alpha * 0.28})`);
    haze.addColorStop(1, "rgba(160, 150, 138, 0)");
    pen.fillStyle = haze;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  }
}
