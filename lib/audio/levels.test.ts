import { describe, expect, it } from "vitest";
import { layerLoudness, mixTrim } from "@/lib/audio/engine";

describe("ambience loudness", () => {
  it("follows the master volume and the sound slider", () => {
    const full = layerLoudness(1, 1, "rain");
    expect(layerLoudness(0.5, 1, "rain")).toBeCloseTo(full * 0.5);
    expect(layerLoudness(1, 0, "rain")).toBe(0);
    expect(layerLoudness(0.7, 0.4, "rain")).toBeGreaterThan(0);
  });

  it("turns a full mix down so the gains cannot add past full scale", () => {
    const one = mixTrim([0.5]);
    expect(one[0]).toBeCloseTo(0.5);
    const six = mixTrim([0.72, 0.72, 0.72, 0.72, 0.72, 0.72]);
    expect(six.reduce((sum, level) => sum + level, 0)).toBeCloseTo(0.9);
    expect(Math.max(...six)).toBeLessThan(0.2);
  });
});