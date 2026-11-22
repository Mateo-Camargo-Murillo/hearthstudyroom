import { ambienceBed } from "@/lib/audio/ambience";
import { startPiece } from "@/lib/audio/music";
import { fieldRecording, loopOverlap, RECORDING_GAIN } from "@/lib/audio/recordings";
import type { MusicId } from "@/lib/music";
import type { SoundId } from "@/lib/sounds";

type Stop = () => void;
type Layer = { stop: Stop; gain: GainNode };

const FADE_IN = equalPower(true);
const FADE_OUT = equalPower(false);

export function layerLoudness(master: number, sound: number, id: SoundId) {
  const capped = (value: number) => Math.min(1, Math.max(0, value));
  return capped(master) * capped(sound) * levelFor(id);
}

export class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private layers = new Map<string, Layer>();
  private cache = new Map<string, AudioBuffer>();
  private loads = new Map<string, Promise<AudioBuffer | null>>();
  private tokens = new Map<string, object>();
  private wanted = new Map<SoundId, number>();
  private musicGain: GainNode | null = null;
  private musicId: MusicId | null = null;
  private musicStop: Stop | null = null;

  contextState() {
    return this.context?.state ?? "none";
  }

  async resume() {
    const context = this.ensure();
    if (context.state !== "running") await context.resume();
  }

  setMaster(volume: number) {
    if (!this.master || !this.context) return;
    const next = Math.min(1, Math.max(0, volume));
    // Set the value directly. A scheduled ramp can stay at silence if the
    // context was suspended when the ramp was created.
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setValueAtTime(next, this.context.currentTime);
  }

  sync(active: { id: SoundId; volume: number }[], master: number) {
    const context = this.ensure();
    this.setMaster(master);
    const next = new Map<SoundId, number>();
    for (const sound of active) {
      if (sound.volume > 0.001) next.set(sound.id, sound.volume);
    }
    this.wanted = next;

    for (const [id, layer] of this.layers) {
      if (!next.has(id as SoundId)) {
        layer.stop();
        this.layers.delete(id);
        this.tokens.delete(id);
      }
    }
    for (const id of this.tokens.keys()) {
      if (!next.has(id as SoundId)) this.tokens.delete(id);
    }

    for (const [id, volume] of next) {
      const loudness = layerLoudness(1, volume, id);
      const existing = this.layers.get(id);
      if (existing) {
        fadeTo(context, existing.gain, loudness, 0.08);
        continue;
      }
      if (this.tokens.has(id)) continue;

      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(this.master!);
      const token = {};
      this.tokens.set(id, token);
      const begin = (buffer: AudioBuffer | null) => {
        if (this.tokens.get(id) !== token) {
          safeDisconnect(gain);
          return;
        }
        this.tokens.delete(id);
        const current = this.wanted.get(id);
        if (current == null || !buffer || this.layers.has(id)) {
          safeDisconnect(gain);
          return;
        }
        fadeTo(context, gain, layerLoudness(1, current, id), 0.8);
        const stop = startLayer(context, gain, id, buffer);
        this.layers.set(id, { stop, gain });
      };

      if (id === "white-noise" || id === "brown-noise") begin(this.noiseBuffer(context, id));
      else void this.loadRecording(context, id).then(begin);
    }
  }

  stop() {
    this.wanted.clear();
    this.tokens.clear();
    for (const layer of this.layers.values()) layer.stop();
    this.layers.clear();
  }

  playMusic(id: MusicId, volume: number) {
    const context = this.ensure();
    const gain = this.ensureMusic(context);
    aim(context, gain, Math.min(1, Math.max(0, volume)) * 0.85);
    if (this.musicId === id && this.musicStop) return;
    this.musicStop?.();
    this.musicId = id;
    this.musicStop = startPiece(context, gain, id);
  }

  stopMusic() {
    this.musicStop?.();
    this.musicStop = null;
    this.musicId = null;
    if (this.musicGain && this.context) aim(this.context, this.musicGain, 0);
  }

  chime() {
    const context = this.ensure();
    const now = context.currentTime;
    const gain = context.createGain();
    gain.connect(this.master ?? context.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    for (const frequency of [523.25, 659.25]) {
      const osc = context.createOscillator();
      osc.type = "sine";
      osc.frequency.value = frequency;
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  }

  private ensure() {
    if (!this.context) {
      const context = new AudioContext();
      const master = context.createGain();
      master.gain.value = 0.7;
      const limiter = context.createDynamicsCompressor();
      // A ceiling, not a compressor. It stays out of the way until a mix
      // actually approaches full scale.
      limiter.threshold.value = -2.5;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      master.connect(limiter);
      limiter.connect(context.destination);
      this.context = context;
      this.master = master;
    }
    return this.context;
  }

  private ensureMusic(context: AudioContext) {
    if (this.musicGain) return this.musicGain;
    const gain = context.createGain();
    gain.gain.value = 0.0001;
    // Keep the bus open. A lowpass here was removing the hats, so the loop
    // sounded like a few faint notes and then nothing.
    gain.connect(context.destination);
    this.musicGain = gain;
    return gain;
  }

  private noiseBuffer(context: AudioContext, id: SoundId) {
    const cached = this.cache.get(id);
    if (cached) return cached;
    const rendered = ambienceBed(id, context.sampleRate);
    if (!rendered) return null;
    const buffer = context.createBuffer(2, rendered.left.length, context.sampleRate);
    buffer.getChannelData(0).set(rendered.left);
    buffer.getChannelData(1).set(rendered.right);
    this.cache.set(id, buffer);
    return buffer;
  }

  private loadRecording(context: AudioContext, id: SoundId) {
    const cached = this.cache.get(id);
    if (cached) return Promise.resolve(cached);
    const existing = this.loads.get(id);
    if (existing) return existing;
    const recording = fieldRecording(id);
    if (!recording) return Promise.resolve(null);
    const job = fetch(recording.file)
      .then((response) => {
        if (!response.ok) throw new Error(`${recording.file} returned ${response.status}`);
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes.slice(0)))
      .then((buffer) => {
        this.cache.set(id, buffer);
        return buffer;
      })
      .catch((error: unknown) => {
        console.error(error);
        this.loads.delete(id);
        return null;
      });
    this.loads.set(id, job);
    return job;
  }
}

function levelFor(id: SoundId) {
  if (id === "white-noise" || id === "brown-noise") return 0.28;
  return RECORDING_GAIN;
}

function aim(context: AudioContext, gain: GainNode, value: number) {
  const next = Math.min(1, Math.max(0, value));
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setValueAtTime(next, context.currentTime);
}

function fadeTo(context: AudioContext, gain: GainNode, value: number, seconds: number) {
  const next = Math.min(1, Math.max(0, value));
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(next, now + seconds);
}

function startLayer(context: AudioContext, destination: GainNode, id: SoundId, buffer: AudioBuffer): Stop {
  const recording = fieldRecording(id);
  if (recording) return startCrossfade(context, destination, buffer, recording.fadeSeconds);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(destination);
  source.start();
  return () => release(context, destination, [source]);
}

function startCrossfade(context: AudioContext, destination: GainNode, buffer: AudioBuffer, fadeSeconds: number): Stop {
  const { fade, period } = loopOverlap(buffer.duration, fadeSeconds);
  const sources: { source: AudioBufferSourceNode; end: number }[] = [];
  let cancelled = false;
  let timer = 0;

  if (fade <= 0) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.start();
    return () => release(context, destination, [source]);
  }

  let nextAt = context.currentTime + 0.03;
  const arm = (when: number) => {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(destination);
    const end = when + buffer.duration;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.setValueCurveAtTime(FADE_IN, when, fade);
    gain.gain.setValueCurveAtTime(FADE_OUT, end - fade, fade);
    source.start(when);
    source.stop(end + 0.05);
    sources.push({ source, end });
  };

  const pump = () => {
    if (cancelled) return;
    const now = context.currentTime;
    while (sources.length > 0 && sources[0].end < now - 1) sources.shift();
    const horizon = now + Math.max(period * 2, 1);
    while (nextAt <= horizon) {
      arm(nextAt);
      nextAt += period;
    }
    timer = window.setTimeout(pump, Math.min(5000, Math.max(400, period * 400)));
  };
  pump();

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    release(context, destination, sources.map((item) => item.source));
  };
}

function release(context: AudioContext, destination: GainNode, sources: AudioBufferSourceNode[]) {
  const time = context.currentTime;
  destination.gain.cancelScheduledValues(time);
  destination.gain.setValueAtTime(Math.max(0.0001, destination.gain.value), time);
  destination.gain.setTargetAtTime(0.0001, time, 0.12);
  window.setTimeout(() => {
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        // The source may already have stopped.
      }
    }
    safeDisconnect(destination);
  }, 800);
}

function safeDisconnect(node: AudioNode) {
  try {
    node.disconnect();
  } catch {
    // Already disconnected.
  }
}

function equalPower(rising: boolean) {
  const steps = 64;
  const curve = new Float32Array(steps);
  for (let index = 0; index < steps; index += 1) {
    const t = index / (steps - 1);
    curve[index] = Math.sin((rising ? t : 1 - t) * (Math.PI / 2));
  }
  return curve;
}

let engine: SoundEngine | null = null;

export function getSoundEngine() {
  engine ??= new SoundEngine();
  return engine;
}
