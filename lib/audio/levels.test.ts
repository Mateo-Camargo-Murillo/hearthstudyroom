import { describe, expect, it } from "vitest";
import { layerLoudness } from "@/lib/audio/engine";

describe("ambience loudness", () => {
  it("follows the master volume and the sound slider", () => {
    const full = layerLoudness(1, 1, "rain");
    expect(layerLoudness(0.5, 1, "rain")).toBeCloseTo(full * 0.5);
    expect(layerLoudness(1, 0, "rain")).toBe(0);
    expect(layerLoudness(0.7, 0.4, "rain")).toBeGreaterThan(0);
  });
});