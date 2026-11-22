import { describe, expect, it } from "vitest";
import { ambienceBed } from "@/lib/audio/ambience";
import type { SoundId } from "@/lib/sounds";

const RATE = 22050;

function rms(data: Float32Array) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
  return Math.sqrt(sum / data.length);
}

describe("noise masks", () => {
  it("keeps white and brown noise finite, stereo, and loopable", () => {
    for (const id of ["white-noise", "brown-noise"] as const) {
      const bed = ambienceBed(id, RATE);
      expect(bed, id).not.toBeNull();
      expect(bed!.left.length).toBe(bed!.right.length);
      expect(bed!.left.length).toBe(RATE * 8);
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

  it("does not synthesize the environmental sounds", () => {
    const recorded: SoundId[] = ["rain", "heavy-rain", "thunderstorm", "ocean", "wind", "fireplace", "cafe", "forest", "keyboard"];
    for (const id of recorded) expect(ambienceBed(id, RATE), id).toBeNull();
  });
});
