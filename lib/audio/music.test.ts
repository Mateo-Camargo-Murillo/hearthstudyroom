import { describe, expect, it } from "vitest";
import { eventsFor, pieceTempo } from "@/lib/audio/music";
import { MUSIC_PIECES } from "@/lib/music";

describe("study music", () => {
  it("gives every piece a tempo and an audible first beat", () => {
    for (const piece of MUSIC_PIECES) {
      expect(pieceTempo(piece.id)).toBeGreaterThan(40);
      expect(eventsFor(piece.id, 0).length).toBeGreaterThan(0);
    }
  });

  it("starts rainy lo-fi with a kick and a chord", () => {
    const kinds = eventsFor("rainy-lofi", 0).map((event) => event.kind);
    expect(kinds).toContain("kick");
    expect(kinds).toContain("chord");
  });

  it("keeps the piano and the ambient piece free of drums", () => {
    for (const id of ["dreamy-piano", "peaceful-ambient"] as const) {
      const kinds = new Set(Array.from({ length: 32 }, (_, step) => eventsFor(id, step)).flat().map((event) => event.kind));
      expect(kinds.has("kick")).toBe(false);
      expect(kinds.has("hat")).toBe(false);
    }
  });
});
