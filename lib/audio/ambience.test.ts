import { describe, expect, it } from "vitest";
import { ambienceBed } from "@/lib/audio/ambience";
import type { SoundId } from "@/lib/sounds";

const RATE = 22050;

function rms(data: Float32Array) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
  return Math.sqrt(sum / data.length);
}

function spikiness(data: Float32Array, rate: number) {
  const win = Math.max(1, Math.floor(rate * 0.02));
  const values: number[] = [];
  for (let i = 0; i + win < data.length; i += win) values.push(rms(data.subarray(i, i + win)));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

describe("ambience beds", () => {
  it("keeps every loop finite, stereo, and inside a usable level", () => {
    const ids: SoundId[] = ["rain", "heavy-rain", "thunderstorm", "ocean", "wind", "fireplace", "cafe", "forest", "white-noise", "brown-noise"];
    for (const id of ids) {
      const bed = ambienceBed(id, RATE);
      expect(bed, id).not.toBeNull();
      expect(bed!.left.length).toBe(bed!.right.length);
      expect(bed!.left.length).toBeGreaterThan(RATE);
      let peak = 0;
      let finite = true;
      for (let i = 0; i < bed!.left.length; i += 1) {
        if (!Number.isFinite(bed!.left[i]) || !Number.isFinite(bed!.right[i])) finite = false;
        peak = Math.max(peak, Math.abs(bed!.left[i]), Math.abs(bed!.right[i]));
      }
      expect(finite, id).toBe(true);
      expect(peak, id).toBeGreaterThan(0.02);
      expect(peak, id).toBeLessThanOrEqual(1);
      expect(rms(bed!.left), id).toBeGreaterThan(0.02);
    }
  });

  it("lets rain patter faster than an ocean swell, and lets wind gust", () => {
    const rain = ambienceBed("rain", RATE)!;
    const ocean = ambienceBed("ocean", RATE)!;
    const wind = ambienceBed("wind", RATE)!;
    expect(spikiness(rain.left, RATE)).toBeGreaterThan(spikiness(ocean.left, RATE));
    const chunks = 4;
    const size = Math.floor(wind.left.length / chunks);
    const levels = Array.from({ length: chunks }, (_, index) => rms(wind.left.subarray(index * size, (index + 1) * size)));
    expect(Math.max(...levels) / Math.min(...levels)).toBeGreaterThan(1.25);
  });

  it("leaves keyboard clicks to the live player", () => {
    expect(ambienceBed("keyboard", RATE)).toBeNull();
  });
});
