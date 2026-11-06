"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const CUP_X = 858;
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
    const wisps = Array.from({ length: reduced ? 5 : 11 }, () => makeWisp(Math.random()));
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
  wisp.x = CUP_X - 34 + Math.random() * 68;
  wisp.y = CUP_Y + Math.random() * 10;
  wisp.age = 0;
  wisp.life = 2.8 + Math.random() * 1.8;
  wisp.rise = 110 + Math.random() * 55;
  wisp.sway = 14 + Math.random() * 18;
  wisp.phase = Math.random() * Math.PI * 2;
  wisp.size = 8 + Math.random() * 8;
}

function drawWisp(pen: CanvasRenderingContext2D, wisp: Wisp) {
  for (let step = 0; step < 6; step += 1) {
    const progress = wisp.age / wisp.life - step * 0.045;
    if (progress <= 0) continue;
    const rise = wisp.rise * (progress * (2 - progress));
    const curl = Math.sin(wisp.phase + progress * 6.2) * wisp.sway * progress + Math.sin(wisp.phase * 1.6 + progress * 2.4) * 8 * progress;
    const x = wisp.x + curl;
    const y = wisp.y - rise;
    const fade = Math.sin(Math.min(1, progress) * Math.PI);
    const tail = 1 - step / 6;
    const alpha = fade * fade * 0.2 * tail;
    const radius = (3.5 + progress * 14) * (0.45 + tail * 0.55);
    const puff = pen.createRadialGradient(x, y, 0, x, y, radius);
    puff.addColorStop(0, `rgba(244, 240, 234, ${alpha})`);
    puff.addColorStop(0.55, `rgba(226, 220, 210, ${alpha * 0.35})`);
    puff.addColorStop(1, "rgba(226, 220, 210, 0)");
    pen.fillStyle = puff;
    pen.beginPath();
    pen.ellipse(x, y, radius * 0.55, radius * 1.35, curl * 0.012, 0, Math.PI * 2);
    pen.fill();
  }
}
