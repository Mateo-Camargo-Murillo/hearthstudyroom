#!/usr/bin/env node
/**
 * Decode every field recording, bake a seamless loop, then synthesize ten
 * minutes of continuous playback and assert the signal never goes silent —
 * including across every loop boundary.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOAK_SECONDS = 600;
const RATE = 22050;

const RECORDINGS = [
  { id: "rain", file: "public/sounds/rain.m4a", fadeSeconds: 1.2 },
  { id: "heavy-rain", file: "public/sounds/heavy-rain.m4a", fadeSeconds: 1.2 },
  { id: "ocean", file: "public/sounds/ocean.m4a", fadeSeconds: 1.6 },
  { id: "forest", file: "public/sounds/forest.m4a", fadeSeconds: 1.2 },
  { id: "wind", file: "public/sounds/wind.m4a", fadeSeconds: 1.4 },
  { id: "cafe", file: "public/sounds/cafe.m4a", fadeSeconds: 1 },
  { id: "fireplace", file: "public/sounds/fireplace.m4a", fadeSeconds: 0.7 },
  { id: "keyboard", file: "public/sounds/keyboard.m4a", fadeSeconds: 0.28 },
  { id: "thunderstorm", file: "public/sounds/thunderstorm.m4a", fadeSeconds: 1.4 },
];

function loopOverlap(duration, fadeSeconds) {
  if (duration < 2.5) return { fade: 0, period: duration };
  const fade = Math.min(Math.max(fadeSeconds, 0.05), duration * 0.2);
  return { fade, period: duration - fade };
}

function decodeStereo(file) {
  const raw = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", file, "-ac", "2", "-ar", String(RATE), "-f", "f32le", "-"],
    { maxBuffer: 256 * 1024 * 1024 },
  );
  const samples = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  const frames = Math.floor(samples.length / 2);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    left[i] = samples[i * 2];
    right[i] = samples[i * 2 + 1];
  }
  return { left, right, duration: frames / RATE };
}

function makeSeamless(channel, fadeSeconds, duration) {
  const { fade, period } = loopOverlap(duration, fadeSeconds);
  const periodFrames = Math.max(1, Math.floor(period * RATE));
  const fadeFrames = Math.max(0, Math.min(periodFrames - 1, Math.floor(fade * RATE)));
  const out = channel.subarray(0, periodFrames).slice();
  if (fadeFrames <= 0) return out;
  const start = periodFrames - fadeFrames;
  for (let i = 0; i < fadeFrames; i += 1) {
    const t = i / fadeFrames;
    const fadeOut = Math.cos(t * Math.PI * 0.5);
    const fadeIn = Math.sin(t * Math.PI * 0.5);
    out[start + i] = (channel[start + i] ?? 0) * fadeOut + (channel[i] ?? 0) * fadeIn;
  }
  return out;
}

function windowRms(data, center, radius = 2048) {
  const start = Math.max(0, center - radius);
  const end = Math.min(data.length, center + radius);
  let sum = 0;
  let count = 0;
  for (let i = start; i < end; i += 1) {
    const sample = data[i] ?? 0;
    sum += sample * sample;
    count += 1;
  }
  return count > 0 ? Math.sqrt(sum / count) : 0;
}

function discontinuity(a, b, radius = 64) {
  // Compare last samples of a cycle to first samples of the next (identical buffer).
  let sum = 0;
  let count = 0;
  for (let i = 0; i < radius; i += 1) {
    const tail = a[a.length - radius + i] ?? 0;
    const head = b[i] ?? 0;
    const delta = tail - head;
    sum += delta * delta;
    count += 1;
  }
  return count > 0 ? Math.sqrt(sum / count) : 0;
}

function soak(loop) {
  const total = Math.floor(SOAK_SECONDS * RATE);
  const hop = Math.floor(RATE * 0.5);
  let silentWindows = 0;
  let checked = 0;
  let minRms = Infinity;
  let maxRms = 0;
  for (let frame = 0; frame < total; frame += hop) {
    let sum = 0;
    const end = Math.min(total, frame + hop);
    for (let i = frame; i < end; i += 1) {
      const sample = loop[i % loop.length] ?? 0;
      sum += sample * sample;
    }
    const rms = Math.sqrt(sum / Math.max(1, end - frame));
    minRms = Math.min(minRms, rms);
    maxRms = Math.max(maxRms, rms);
    checked += 1;
    if (rms < 0.0008) silentWindows += 1;
  }
  // Also sample every loop boundary across the soak.
  const cycles = Math.floor(total / loop.length);
  let boundarySilent = 0;
  for (let cycle = 1; cycle <= cycles; cycle += 1) {
    const join = cycle * loop.length;
    // Synthetic stream is contiguous repeats; measure energy around the join.
    let sum = 0;
    for (let i = -2048; i < 2048; i += 1) {
      const idx = join + i;
      if (idx < 0 || idx >= total) continue;
      const sample = loop[((idx % loop.length) + loop.length) % loop.length] ?? 0;
      sum += sample * sample;
    }
    const rms = Math.sqrt(sum / 4096);
    if (rms < 0.0008) boundarySilent += 1;
  }
  return { silentWindows, checked, minRms, maxRms, cycles, boundarySilent };
}

const report = [];
let failed = false;

for (const recording of RECORDINGS) {
  const file = path.join(root, recording.file);
  const decoded = decodeStereo(file);
  const left = makeSeamless(decoded.left, recording.fadeSeconds, decoded.duration);
  const right = makeSeamless(decoded.right, recording.fadeSeconds, decoded.duration);
  const mono = new Float32Array(left.length);
  for (let i = 0; i < left.length; i += 1) mono[i] = ((left[i] ?? 0) + (right[i] ?? 0)) * 0.5;

  const mid = windowRms(mono, Math.floor(mono.length / 2));
  const join = windowRms(mono, mono.length - 1, 1024);
  const jump = discontinuity(mono, mono);
  const result = soak(mono);
  const short = decoded.duration < 60;
  const ok = result.silentWindows === 0 && result.boundarySilent === 0 && join > mid * 0.15;

  if (!ok) failed = true;
  report.push({
    id: recording.id,
    durationSec: Number(decoded.duration.toFixed(2)),
    loopPeriodSec: Number((mono.length / RATE).toFixed(2)),
    soakMinutes: SOAK_SECONDS / 60,
    cyclesInSoak: result.cycles,
    minRms: Number(result.minRms.toFixed(5)),
    maxRms: Number(result.maxRms.toFixed(5)),
    joinRms: Number(join.toFixed(5)),
    midRms: Number(mid.toFixed(5)),
    loopJumpRms: Number(jump.toFixed(5)),
    silentWindows: result.silentWindows,
    boundarySilent: result.boundarySilent,
    shortForNaturalLoop: short,
    ok,
  });
  console.log(
    `${ok ? "OK" : "FAIL"} ${recording.id.padEnd(14)} source=${decoded.duration.toFixed(1)}s loop=${(mono.length / RATE).toFixed(1)}s cycles=${result.cycles} minRms=${result.minRms.toFixed(4)} joinRms=${join.toFixed(4)} jump=${jump.toFixed(4)}${short ? " (short source)" : ""}`,
  );
}

const outDir = path.join(root, "tmp");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "ambience-soak-report.json");
writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), soakSeconds: SOAK_SECONDS, report }, null, 2));
console.log(`Wrote ${outFile}`);
if (failed) {
  console.error("One or more ambience soaks failed.");
  process.exit(1);
}
