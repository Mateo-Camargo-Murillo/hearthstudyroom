import { describe, expect, it } from "vitest";
import {
  hogwartsCloudPixel,
  hogwartsDaySky,
  hogwartsNightBuilding,
  hogwartsNightSky,
  hogwartsDayWater,
  hogwartsPlateLight,
  hogwartsSunPixel,
} from "@/components/study/hogwarts-atmosphere";

describe("hogwarts day masks", () => {
  it("keeps blue sky and bright clouds, and leaves the mountains out", () => {
    expect(hogwartsDaySky(99, 162, 216, 20)).toBe(true);
    expect(hogwartsDaySky(222, 220, 225, 70)).toBe(true);
    expect(hogwartsDaySky(69, 70, 72, 160)).toBe(false);
    expect(hogwartsDaySky(110, 116, 130, 180)).toBe(false);
    expect(hogwartsDaySky(37, 40, 49, 180)).toBe(false);
  });

  it("keeps the lake and leaves the cliff, grass, and rock out", () => {
    expect(hogwartsDayWater(91, 115, 143, 640)).toBe(true);
    expect(hogwartsDayWater(54, 80, 103, 660)).toBe(true);
    expect(hogwartsDayWater(119, 153, 181, 590)).toBe(true);
    expect(hogwartsDayWater(91, 115, 143, 400)).toBe(false);
    expect(hogwartsDayWater(38, 35, 20, 640)).toBe(false);
    expect(hogwartsDayWater(87, 80, 36, 640)).toBe(false);
    expect(hogwartsDayWater(12, 9, 4, 660)).toBe(false);
    expect(hogwartsDayWater(33, 42, 46, 660)).toBe(false);
    expect(hogwartsDayWater(118, 101, 57, 660)).toBe(false);
  });

  it("moves cloud bodies and leaves the sun, stars, and clear sky alone", () => {
    expect(hogwartsPlateLight(40, 3, 60)).toBe("night");
    expect(hogwartsPlateLight(160, 180, 140)).toBe("sunset");
    expect(hogwartsPlateLight(170, 120, 190)).toBe("day");
    expect(hogwartsCloudPixel(212, 219, 230, "day")).toBe(true);
    expect(hogwartsCloudPixel(109, 169, 218, "day")).toBe(false);
    expect(hogwartsCloudPixel(186, 161, 143, "sunset")).toBe(true);
    expect(hogwartsCloudPixel(218, 179, 135, "sunset")).toBe(false);
    expect(hogwartsCloudPixel(250, 185, 129, "sunset")).toBe(false);
    expect(hogwartsCloudPixel(32, 57, 97, "night")).toBe(true);
    expect(hogwartsCloudPixel(3, 29, 65, "night")).toBe(false);
    expect(hogwartsCloudPixel(220, 222, 230, "night")).toBe(false);
    expect(hogwartsCloudPixel(180, 140, 70, "night")).toBe(false);
    expect(hogwartsSunPixel(250, 185, 129)).toBe(true);
    expect(hogwartsSunPixel(212, 219, 230)).toBe(false);
    expect(hogwartsNightBuilding(1, 5, 11)).toBe(true);
    expect(hogwartsNightBuilding(206, 169, 144)).toBe(true);
    expect(hogwartsNightBuilding(4, 21, 48)).toBe(false);
    expect(hogwartsNightBuilding(57, 76, 108)).toBe(false);
    expect(hogwartsNightSky(4, 21, 48)).toBe(true);
    expect(hogwartsNightSky(32, 57, 97)).toBe(true);
    expect(hogwartsNightSky(220, 222, 230)).toBe(true);
    expect(hogwartsNightSky(1, 5, 11)).toBe(false);
    expect(hogwartsNightSky(206, 169, 144)).toBe(false);
  });
});
