import { startPiece } from "@/lib/audio/music";
import type { MusicId } from "@/lib/music";
import type { SoundId } from "@/lib/sounds";

type Stop = () => void;
type Layer = { stop: Stop; gain: GainNode };

export function layerLoudness(master: number, sound: number, id: SoundId) {
  const capped = (value: number) => Math.min(1, Math.max(0, value));
  return capped(master) * capped(sound) * levelFor(id);
}

export class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private layers = new Map<string, Layer>();
  private noiseCache = new Map<string, AudioBuffer>();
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
    const wanted = new Set(active.map((sound) => sound.id));
    for (const [id, layer] of this.layers) {
      if (!wanted.has(id as SoundId)) {
        layer.stop();
        this.layers.delete(id);
      }
    }
    for (const sound of active) {
      if (sound.volume <= 0.001) {
        this.layers.get(sound.id)?.stop();
        this.layers.delete(sound.id);
        continue;
      }
      const loudness = layerLoudness(1, sound.volume, sound.id);
      const existing = this.layers.get(sound.id);
      if (existing) {
        aim(context, existing.gain, loudness);
        continue;
      }
      const gain = context.createGain();
      gain.connect(this.master!);
      aim(context, gain, loudness);
      const stop = startLayer(context, gain, sound.id, this.buffer(context, sound.id));
      this.layers.set(sound.id, { stop, gain });
    }
  }

  stop() {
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
      master.connect(context.destination);
      this.context = context;
      this.master = master;
    }
    return this.context;
  }

  private ensureMusic(context: AudioContext) {
    if (this.musicGain) return this.musicGain;
    const gain = context.createGain();
    gain.gain.value = 0.0001;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2200;
    gain.connect(filter);
    filter.connect(context.destination);
    this.musicGain = gain;
    return gain;
  }

  private buffer(context: AudioContext, id: SoundId) {
    const kind = id === "brown-noise" || id === "ocean" || id === "wind" || id === "fireplace" ? "brown" : "white";
    const cached = this.noiseCache.get(kind);
    if (cached) return cached;
    const seconds = 2;
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let index = 0; index < data.length; index += 1) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      data[index] = kind === "brown" ? Math.max(-1, Math.min(1, brown * 3.5)) : white;
    }
    this.noiseCache.set(kind, buffer);
    return buffer;
  }
}

function aim(context: AudioContext, gain: GainNode, value: number) {
  const next = Math.min(1, Math.max(0, value));
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setValueAtTime(next, context.currentTime);
}

function startLayer(context: AudioContext, destination: GainNode, id: SoundId, buffer: AudioBuffer): Stop {
  const stops: Stop[] = [];
  const loop = (type: BiquadFilterType, frequency: number, q: number, amount: number) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const layer = context.createGain();
    layer.gain.value = amount;
    source.connect(filter);
    filter.connect(layer);
    layer.connect(destination);
    source.start();
    stops.push(() => source.stop());
  };

  if (id === "rain" || id === "heavy-rain") {
    loop("bandpass", id === "heavy-rain" ? 680 : 1100, 0.55, id === "heavy-rain" ? 1.35 : 1.05);
    if (id === "heavy-rain") loop("lowpass", 240, 0.7, 0.7);
  }
  if (id === "fireplace") loop("lowpass", 420, 0.6, 0.8);
  if (id === "cafe") loop("bandpass", 700, 0.5, 0.45);
  if (id === "thunderstorm") loop("lowpass", 240, 0.5, 0.85);
  if (id === "ocean") loop("lowpass", 360, 0.7, 0.8);
  if (id === "forest") loop("lowpass", 900, 0.4, 0.25);
  if (id === "wind") loop("bandpass", 500, 0.3, 0.55);
  if (id === "white-noise") loop("highpass", 180, 0.2, 0.35);
  if (id === "brown-noise") loop("lowpass", 800, 0.2, 0.7);

  let cancelled = false;
  let timer = 0;
  const burst = () => {
    if (cancelled) return;
    if (id === "rain" || id === "heavy-rain" || id === "thunderstorm") droplet(context, destination, buffer);
    if (id === "fireplace") crackle(context, destination, buffer);
    if (id === "cafe" && Math.random() > 0.72) clink(context, destination);
    if (id === "thunderstorm" && Math.random() > 0.86) thunder(context, destination);
    if (id === "forest" && Math.random() > 0.55) bird(context, destination);
    if (id === "keyboard") click(context, destination, buffer);
    if (id === "ocean") swell(context, destination);
    const wait = id === "keyboard" ? 90 + Math.random() * 280 : id === "heavy-rain" ? 40 + Math.random() * 90 : 120 + Math.random() * 260;
    timer = window.setTimeout(burst, wait);
  };
  if (id !== "white-noise" && id !== "brown-noise" && id !== "wind") timer = window.setTimeout(burst, 200);

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    const time = context.currentTime;
    destination.gain.cancelScheduledValues(time);
    destination.gain.setTargetAtTime(0, time, 0.05);
    for (const stop of stops) {
      try {
        stop();
      } catch {
        // The source may already have stopped.
      }
    }
    window.setTimeout(() => destination.disconnect(), 400);
  };
}

function levelFor(id: SoundId) {
  if (id === "white-noise" || id === "brown-noise") return 0.28;
  if (id === "keyboard") return 0.55;
  if (id === "cafe") return 0.55;
  if (id === "rain" || id === "heavy-rain") return 0.85;
  return 0.6;
}

function droplet(context: AudioContext, destination: AudioNode, buffer: AudioBuffer) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1400 + Math.random() * 2200;
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12 + Math.random() * 0.18, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(now);
  source.stop(now + 0.1);
}

function crackle(context: AudioContext, destination: AudioNode, buffer: AudioBuffer) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 1800;
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.2, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(now);
  source.stop(now + 0.06);
}

function clink(context: AudioContext, destination: AudioNode) {
  const osc = context.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 1800 + Math.random() * 800;
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.05, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(now);
  osc.stop(now + 0.2);
}

function thunder(context: AudioContext, destination: AudioNode) {
  const osc = context.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(90, context.currentTime);
  osc.frequency.exponentialRampToValueAtTime(40, context.currentTime + 1.2);
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.35, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(now);
  osc.stop(now + 1.7);
}

function bird(context: AudioContext, destination: AudioNode) {
  const osc = context.createOscillator();
  osc.type = "sine";
  const now = context.currentTime;
  const start = 1800 + Math.random() * 1200;
  osc.frequency.setValueAtTime(start, now);
  osc.frequency.exponentialRampToValueAtTime(start * 1.4, now + 0.12);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.04, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(now);
  osc.stop(now + 0.2);
}

function click(context: AudioContext, destination: AudioNode, buffer: AudioBuffer) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 2500;
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.25, now + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(now);
  source.stop(now + 0.04);
}

function swell(context: AudioContext, destination: GainNode) {
  const now = context.currentTime;
  const current = Math.max(destination.gain.value, 0.2);
  destination.gain.setTargetAtTime(current * 0.75, now, 0.4);
  destination.gain.setTargetAtTime(current, now + 1.6, 0.8);
}

let engine: SoundEngine | null = null;

export function getSoundEngine() {
  engine ??= new SoundEngine();
  return engine;
}
