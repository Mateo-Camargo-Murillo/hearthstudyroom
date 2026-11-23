import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIELD_RECORDINGS, loopOverlap, RECORDING_GAIN, soundUrl, SOUND_ASSET_VERSION } from "@/lib/audio/recordings";
import { SOUNDS, type SoundId } from "@/lib/sounds";

describe("field recordings", () => {
  it("covers every environmental sound and leaves the noise masks generated", () => {
    const recorded = new Set(FIELD_RECORDINGS.map((recording) => recording.id));
    for (const sound of SOUNDS) {
      if (sound.id === "white-noise" || sound.id === "brown-noise") expect(recorded.has(sound.id)).toBe(false);
      else expect(recorded.has(sound.id), sound.id).toBe(true);
    }
  });

  it("overlaps a long file and refuses to overlap a short one", () => {
    expect(loopOverlap(335, 1.2)).toEqual({ fade: 1.2, period: 333.8 });
    expect(loopOverlap(1, 0.8).fade).toBe(0);
    expect(RECORDING_GAIN).toBeGreaterThan(0.4);
    expect(RECORDING_GAIN).toBeLessThan(1);
    expect(soundUrl("/sounds/rain.m4a")).toBe(`/sounds/rain.m4a?v=${SOUND_ASSET_VERSION}`);
  });

  it("ships stereo 44.1 kHz files that stay under full scale", () => {
    for (const recording of FIELD_RECORDINGS) {
      const file = path.join(process.cwd(), "public", recording.file);
      expect(existsSync(file), recording.file).toBe(true);
      expect(statSync(file).size, recording.file).toBeGreaterThan(80_000);
      const probe = execFileSync(
        "ffprobe",
        ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels,bit_rate", "-show_entries", "format=duration,bit_rate", "-of", "json", file],
        { encoding: "utf8" },
      );
      const parsed = JSON.parse(probe) as { streams: { codec_name: string; sample_rate: string; channels: number; bit_rate?: string }[]; format: { duration: string; bit_rate?: string } };
      const stream = parsed.streams[0];
      expect(stream.codec_name, recording.id).toBe("aac");
      expect(stream.sample_rate, recording.id).toBe("44100");
      expect(stream.channels, recording.id).toBe(2);
      const bitrate = Number(stream.bit_rate || parsed.format.bit_rate || 0);
      expect(bitrate, recording.id).toBeGreaterThanOrEqual(140_000);
      expect(Number(parsed.format.duration), recording.id).toBeGreaterThan(20);

      const stats = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "astats=metadata=1:reset=0", "-f", "null", "-"], { encoding: "utf8" });
      expect(stats.status, recording.id).toBe(0);
      const overall = `${stats.stderr}`.split("Overall").pop() ?? "";
      const peak = Number(overall.match(/Peak level dB:\s*(-?\d+(?:\.\d+)?)/)?.[1]);
      const rms = Number(overall.match(/RMS level dB:\s*(-?\d+(?:\.\d+)?)/)?.[1]);
      expect(Number.isFinite(peak), recording.id).toBe(true);
      expect(peak, recording.id).toBeLessThan(-0.2);
      expect(rms, recording.id).toBeGreaterThan(-50);
      expect(rms, recording.id).toBeLessThan(-18);
    }
  }, 120_000);
});

describe("mix headroom", () => {
  it("keeps the loudest six-sound window under full scale at the playback gain", () => {
    const windows = FIELD_RECORDINGS.map((recording) => {
      const file = path.join(process.cwd(), "public", recording.file);
      const raw = execFileSync(
        "ffmpeg",
        ["-v", "error", "-ss", "8", "-t", "6", "-i", file, "-ac", "2", "-ar", "16000", "-f", "f32le", "-"],
        { encoding: "buffer", maxBuffer: 16 * 1024 * 1024 },
      );
      const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
      return { id: recording.id as SoundId, samples };
    });
    const frames = Math.min(...windows.map((window) => Math.floor(window.samples.length / 2)));
    let peak = 0;
    let sumSq = 0;
    for (let index = 0; index < frames; index += 1) {
      let left = 0;
      let right = 0;
      for (const window of windows) {
        left += window.samples[index * 2] * RECORDING_GAIN;
        right += window.samples[index * 2 + 1] * RECORDING_GAIN;
      }
      peak = Math.max(peak, Math.abs(left), Math.abs(right));
      sumSq += left * left + right * right;
    }
    const rms = Math.sqrt(sumSq / (frames * 2));
    expect(peak).toBeLessThan(1);
    expect(rms).toBeGreaterThan(0.02);
    expect(rms).toBeLessThan(0.45);
  }, 60_000);
});
