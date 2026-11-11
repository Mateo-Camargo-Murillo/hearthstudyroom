import { describe, expect, it } from "vitest";
import { hogwartsDaySky, hogwartsDayWater, hogwartsSkyMotion } from "@/components/study/hogwarts-atmosphere";

describe("hogwarts day masks", () => {
  it("keeps blue sky and bright clouds, and leaves the mountains out", () => {
    expect(hogwartsDaySky(99, 162, 216, 20)).toBe(true);
    expect(hogwartsDaySky(222, 220, 225, 70)).toBe(true);
    expect(hogwartsDaySky(69, 70, 72, 160)).toBe(false);
    expect(hogwartsDaySky(110, 116, 130, 180)).toBe(false);
    expect(hogwartsDaySky(37, 40, 49, 180)).toBe(false);
  });

  it("leaves the sky still beside the spires and flags", () => {
    expect(hogwartsSkyMotion(12).cover).toBe(0);
    expect(hogwartsSkyMotion(12).edge).toBe(0);
    expect(hogwartsSkyMotion(16).cover).toBeGreaterThan(0);
    expect(hogwartsSkyMotion(16).cover).toBeLessThan(1);
    expect(hogwartsSkyMotion(30).cover).toBe(1);
    expect(hogwartsSkyMotion(30).edge).toBe(1);
  });

  it("keeps the lake and leaves rock, grass, and the picnic out", () => {
    expect(hogwartsDayWater(91, 115, 143, 340)).toBe(true);
    expect(hogwartsDayWater(54, 80, 103, 420)).toBe(true);
    expect(hogwartsDayWater(38, 35, 20, 340)).toBe(false);
    expect(hogwartsDayWater(87, 80, 36, 460)).toBe(false);
    expect(hogwartsDayWater(12, 9, 4, 420)).toBe(false);
  });
});
