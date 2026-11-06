"use client";

import { useEffect, useRef } from "react";
import type { LifeMotion } from "@/components/study/midnight-life";

const IMAGE_W = 1280;
const IMAGE_H = 720;
/** Coffee surface in the bedroom painting, clear of the handle and the rim. */
const CUP_X = 838;
const CUP_Y = 494;
const LIFE = 12;

type Wisp = {
  origin: number;
  rise: number;
  sway: number;
  turns: number;
  lean: number;
  width: number;
  offset: number;
};

const WISPS: Wisp[] = [
  { origin: CUP_X - 5, rise: 34, sway: 5.5, turns: 1.15, lean: -7, width: 1.7, offset: 0 },
  { origin: CUP_X + 1, rise: 50, sway: 8, turns: 1.75, lean: -2.5, width: 2.05, offset: 1 / 3 },
  { origin: CUP_X + 6, rise: 42, sway: 6.4, turns: 0.9, lean: 3.5, width: 1.55, offset: 2 / 3 },
];

export function BedroomSteam({ motion }: { motion: LifeMotion }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef(motion);
  motionRef.current = motion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = canvas.getContext("2d");
    if (!view) return;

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
      const mode = motionRef.current;
      const pace = mode === "off" ? 0.22 : mode === "reduced" ? 0.4 : 1;
      const swayScale = mode === "off" ? 0.25 : mode === "reduced" ? 0.45 : 1;
      elapsed += dt * pace;
      frames += 1;
      canvas.dataset.lifeFrames = String(frames);
      canvas.dataset.motion = mode;

      const boxW = Math.max(1, canvas.clientWidth);
      const boxH = Math.max(1, canvas.clientHeight);
      const dpr = canvas.width / boxW;
      const scale = Math.max(boxW / IMAGE_W, boxH / IMAGE_H);
      const offsetX = boxW * 0.5 - IMAGE_W * scale * 0.5;
      const offsetY = boxH * 0.6 - IMAGE_H * scale * 0.6;

      view.setTransform(dpr, 0, 0, dpr, 0, 0);
      view.clearRect(0, 0, boxW, boxH);
      view.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
      for (const wisp of WISPS) drawWisp(view, wisp, elapsed, swayScale);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-[2]"
      aria-hidden
      data-life="bedroom-steam"
      data-motion={motion}
    />
  );
}

function drawWisp(pen: CanvasRenderingContext2D, wisp: Wisp, elapsed: number, swayScale: number) {
  const head = (elapsed / LIFE + wisp.offset) % 1;
  for (let step = 0; step < 8; step += 1) {
    const progress = head - step * 0.042;
    if (progress <= 0.015) continue;
    const lift = progress * progress * (3 - 2 * progress);
    const curl = Math.sin(progress * wisp.turns * Math.PI * 2) * wisp.sway
      + Math.sin(progress * wisp.turns * Math.PI * 4 + wisp.offset * 6) * wisp.sway * 0.35;
    const x = wisp.origin + curl * swayScale * lift + wisp.lean * swayScale * lift;
    const y = CUP_Y - wisp.rise * lift;
    const env = Math.sin(Math.PI * Math.min(1, progress));
    const alpha = env * env * 0.26 * (1 - step * 0.1);
    const radius = wisp.width * (0.8 + lift * 2.15) * (1 + step * 0.08);
    const haze = pen.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, `rgba(236, 228, 216, ${alpha})`);
    haze.addColorStop(0.45, `rgba(214, 204, 190, ${alpha * 0.35})`);
    haze.addColorStop(1, "rgba(196, 184, 170, 0)");
    pen.fillStyle = haze;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  }
}
