import { describe, expect, it } from "vitest";
import { hogwartsDaySky, hogwartsDayWater } from "@/components/study/hogwarts-atmosphere";

describe("hogwarts day masks", () => {
  it("keeps blue sky and bright clouds, and leaves the mountains out", () => {
    expect(hogwartsDaySky(99, 162, 216, 20)).toBe(true);
    expect(hogwartsDaySky(222, 220, 225, 70)).toBe(true);
    expect(hogwartsDaySky(69, 70, 72, 160)).toBe(false);
    expect(hogwartsDaySky(110, 116, 130, 180)).toBe(false);
    expect(hogwartsDaySky(37, 40, 49, 180)).toBe(false);
  });

  it("keeps the lake and leaves rock, grass, and the picnic out", () => {
    expect(hogwartsDayWater(91, 115, 143, 340)).toBe(true);
    expect(hogwartsDayWater(54, 80, 103, 420)).toBe(true);
    expect(hogwartsDayWater(38, 35, 20, 340)).toBe(false);
    expect(hogwartsDayWater(87, 80, 36, 460)).toBe(false);
    expect(hogwartsDayWater(12, 9, 4, 420)).toBe(false);
  });
});
