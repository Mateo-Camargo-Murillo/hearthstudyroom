import { describe, expect, it } from "vitest";
import { makeSeamlessLoop, windowRms } from "@/lib/audio/loop-buffer";

function fakeBuffer(channels: number, length: number, sampleRate: number, fill?: (channel: number, i: number) => number) {
  const data = Array.from({ length: channels }, (_, channel) => {
    const samples = new Float32Array(length);
    if (fill) {
      for (let i = 0; i < length; i += 1) samples[i] = fill(channel, i);
    }
    return samples;
  });
  return {
    numberOfChannels: channels,
    length,
    sampleRate,
    duration: length / sampleRate,
    getChannelData: (channel: number) => data[channel]!,
    copyFromChannel: () => undefined,
    copyToChannel: () => undefined,
  } as AudioBuffer;
}

class FakeContext {
  createBuffer(channels: number, length: number, sampleRate: number) {
    return fakeBuffer(channels, length, sampleRate);
  }
}

describe("makeSeamlessLoop", () => {
  it("trims by the fade and keeps energy at the loop join", () => {
    const rate = 1000;
    const seconds = 5;
    const buffer = fakeBuffer(1, rate * seconds, rate, (_channel, i) => Math.sin((i / rate) * Math.PI * 2 * 3));
    const context = new FakeContext() as unknown as BaseAudioContext;
    const looped = makeSeamlessLoop(buffer, 0.5, context);
    expect(looped.duration).toBeCloseTo(4.5, 2);
    const join = windowRms(looped, looped.length - 1, 64);
    const mid = windowRms(looped, Math.floor(looped.length / 2), 64);
    expect(join).toBeGreaterThan(mid * 0.25);
    expect(join).toBeGreaterThan(0.01);
  });

  it("returns the full buffer when the take is too short to crossfade", () => {
    const rate = 1000;
    const buffer = fakeBuffer(1, rate * 2, rate, () => 0.2);
    const context = new FakeContext() as unknown as BaseAudioContext;
    const looped = makeSeamlessLoop(buffer, 1, context);
    expect(looped.length).toBe(buffer.length);
  });
});
