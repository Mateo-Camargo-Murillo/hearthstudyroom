import { describe, expect, it } from "vitest";
import { ambienceBed, layersFor } from "@/lib/ambience";
import { DEFAULT_PREFERENCES } from "@/lib/types";

describe("room ambience", () => {
  it("plays rain with the weather when nothing else is chosen", () => {
    expect(ambienceBed("rainy-bedroom", "light")).toEqual({ id: "rain", volume: 0.32 });
    expect(ambienceBed("night-cafe", "heavy")?.id).toBe("heavy-rain");
    expect(ambienceBed("midnight-library", "clear")).toBeNull();
    expect(layersFor("rainy-bedroom", "heavy", DEFAULT_PREFERENCES, false, true)[0]?.id).toBe("heavy-rain");
  });

  it("keeps a chosen sound and stays quiet when ambience is off", () => {
    const prefs = { ...DEFAULT_PREFERENCES, activeSounds: ["fireplace"] };
    expect(layersFor("rainy-bedroom", "heavy", prefs, false, true)).toEqual([{ id: "fireplace", volume: 0.45 }]);
    expect(layersFor("rainy-bedroom", "light", DEFAULT_PREFERENCES, false, false)).toEqual([]);
  });

  it("gives snow and cloud their own beds", () => {
    expect(ambienceBed("snowy-cabin", "heavy")?.id).toBe("wind");
    expect(ambienceBed("snowy-cabin", "clear")?.id).toBe("fireplace");
    expect(ambienceBed("midnight-observatory", "light")?.id).toBe("wind");
    expect(ambienceBed("ocean-view", "clear")).toEqual({ id: "ocean", volume: 0.34 });
    expect(ambienceBed("ocean-view", "heavy")?.id).toBe("heavy-rain");
    expect(ambienceBed("ocean-view", "light")?.id).toBe("rain");
  });
});