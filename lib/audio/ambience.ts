import type { SoundId } from "@/lib/sounds";

export type StereoBed = {
  left: Float32Array;
  right: Float32Array;
};

/**
 * White noise and brown noise are intentional masks, so they are generated.
 * Rain, fire, café, storms, ocean, forest, wind, and typing are field
 * recordings played by the engine. This does not synthesize those.
 */
export function ambienceBed(id: SoundId, sampleRate: number): StereoBed | null {
  if (id !== "white-noise" && id !== "brown-noise") return null;
  const fade = Math.floor(sampleRate * 0.08);
  const length = Math.floor(sampleRate * 8);
  const left = new Float32Array(length + fade);
  const right = new Float32Array(length + fade);
  hiss(left, right, id === "white-noise");
  level(left, right, 0.12);
  seal(left, right, length, fade);
  return { left: left.slice(0, length), right: right.slice(0, length) };
}

function hiss(left: Float32Array, right: Float32Array, white: boolean) {
  const nextL = white ? () => Math.random() * 2 - 1 : brown();
  const nextR = white ? () => Math.random() * 2 - 1 : brown();
  for (let i = 0; i < left.length; i += 1) {
    const shared = white ? 0 : (nextL() + nextR()) * 0.35;
    left[i] = white ? nextL() : shared + nextL() * 0.15;
    right[i] = white ? nextR() : shared + nextR() * 0.15;
  }
}

function seal(left: Float32Array, right: Float32Array, length: number, fade: number) {
  for (const data of [left, right]) {
    for (let i = 0; i < fade; i += 1) {
      const weight = i / fade;
      data[i] = data[length + i] * (1 - weight) + data[i] * weight;
    }
  }
}

function level(left: Float32Array, right: Float32Array, rmsTarget: number) {
  let sum = 0;
  const count = left.length + right.length;
  for (let i = 0; i < left.length; i += 1) sum += left[i] * left[i] + right[i] * right[i];
  const rms = Math.sqrt(sum / count) || 1;
  const gain = rmsTarget / rms;
  for (let i = 0; i < left.length; i += 1) {
    left[i] = Math.tanh(left[i] * gain);
    right[i] = Math.tanh(right[i] * gain);
  }
}

function brown() {
  let last = 0;
  return () => {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    return Math.max(-1, Math.min(1, last * 3.5));
  };
}
