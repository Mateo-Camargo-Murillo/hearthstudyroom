import { describe, expect, it } from "vitest";
import { sanitizePreferences } from "@/lib/preferences";

describe("preference gate", () => {
  it("rejects premium rooms and mixer state for free accounts", () => {
    const result = sanitizePreferences(
      {
        lastRoom: "snowy-cabin",
        activeSounds: ["rain", "ocean"],
        customFocusMinutes: 50,
        favouriteRooms: ["paris-apartment"],
      },
      false,
    );
    expect(result.rejectedPremium).toBe(true);
    expect(result.preferences.lastRoom).toBe("rainy-bedroom");
    expect(result.preferences.customFocusMinutes).toBeNull();
    expect(result.preferences.favouriteRooms).toEqual([]);
  });

  it("keeps a single free sound and a free room", () => {
    const result = sanitizePreferences({ lastRoom: "night-cafe", activeSounds: ["fireplace"], timerAutoSwitch: false }, false);
    expect(result.rejectedPremium).toBe(false);
    expect(result.preferences.lastRoom).toBe("night-cafe");
    expect(result.preferences.activeSounds).toEqual(["fireplace"]);
    expect(result.preferences.timerAutoSwitch).toBe(false);
  });
});
