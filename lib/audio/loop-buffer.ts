import { loopOverlap } from "@/lib/audio/recordings";

/**
 * Build a gapless looping buffer by crossfading the end of the take into the
 * start, then trimming to the overlap period so BufferSource.loop is seamless.
 */
export function makeSeamlessLoop(buffer: AudioBuffer, fadeSeconds: number, context: BaseAudioContext) {
  const { fade, period } = loopOverlap(buffer.duration, fadeSeconds);
  const rate = buffer.sampleRate;
  const periodFrames = Math.max(1, Math.floor(period * rate));
  const fadeFrames = Math.max(0, Math.min(periodFrames - 1, Math.floor(fade * rate)));
  const out = context.createBuffer(buffer.numberOfChannels, periodFrames, rate);

  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const source = buffer.getChannelData(channel);
    const dest = out.getChannelData(channel);
    dest.set(source.subarray(0, periodFrames));
    if (fadeFrames <= 0) continue;
    const start = periodFrames - fadeFrames;
    for (let i = 0; i < fadeFrames; i += 1) {
      const t = i / fadeFrames;
      // Equal-power crossfade hides the AAC loop join.
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const tail = source[start + i] ?? 0;
      const head = source[i] ?? 0;
      dest[start + i] = tail * fadeOut + head * fadeIn;
    }
  }
  return out;
}

/** Sample RMS around a frame index to judge whether a loop join stays alive. */
export function windowRms(buffer: AudioBuffer, centerFrame: number, radius = 2048) {
  let sum = 0;
  let count = 0;
  const start = Math.max(0, centerFrame - radius);
  const end = Math.min(buffer.length, centerFrame + radius);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = start; i < end; i += 1) {
      const sample = data[i] ?? 0;
      sum += sample * sample;
      count += 1;
    }
  }
  return count > 0 ? Math.sqrt(sum / count) : 0;
}
