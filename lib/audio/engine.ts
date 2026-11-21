import { ambienceBed } from "@/lib/audio/ambience";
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
    // Keep the bus open. A lowpass here was removing the hats, so the loop
    // sounded like a few faint notes and then nothing.
    gain.connect(context.destination);
    this.musicGain = gain;
    return gain;
  }

  private buffer(context: AudioContext, id: SoundId) {
    const cached = this.noiseCache.get(id);
    if (cached) return cached;
    const rendered = ambienceBed(id, context.sampleRate);
    if (!rendered) return null;
    const buffer = context.createBuffer(2, rendered.left.length, context.sampleRate);
    buffer.getChannelData(0).set(rendered.left);
    buffer.getChannelData(1).set(rendered.right);
    this.noiseCache.set(id, buffer);
    return buffer;
  }
}

function aim(context: AudioContext, gain: GainNode, value: number) {
  const next = Math.min(1, Math.max(0, value));
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setValueAtTime(next, context.currentTime);
}

function startLayer(context: AudioContext, destination: GainNode, id: SoundId, buffer: AudioBuffer | null): Stop {
  const stops: Stop[] = [];
  if (buffer) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.start();
    stops.push(() => source.stop());
  }

  let cancelled = false;
  let timer = 0;
  let keysLeft = 0;
  const burst = () => {
    if (cancelled) return;
    let wait = 0;
    if (id === "rain" || id === "heavy-rain") {
      closeDrop(context, destination, id === "heavy-rain");
      wait = 1600 + Math.random() * 2400;
    } else if (id === "thunderstorm") {
      if (Math.random() > 0.55) thunder(context, destination);
      else closeDrop(context, destination, true);
      wait = 4200 + Math.random() * 7000;
    } else if (id === "fireplace") {
      pop(context, destination);
      wait = 700 + Math.random() * 1600;
    } else if (id === "cafe") {
      clink(context, destination);
      wait = 4500 + Math.random() * 7000;
    } else if (id === "forest") {
      bird(context, destination);
      wait = 1800 + Math.random() * 3200;
    } else if (id === "keyboard") {
      const heavy = keysLeft === 0 && Math.random() > 0.82;
      keystroke(context, destination, heavy);
      if (keysLeft <= 0) keysLeft = 3 + Math.floor(Math.random() * 8);
      keysLeft -= 1;
      wait = keysLeft > 0 ? 55 + Math.random() * 120 : 380 + Math.random() * 1400;
    }
    if (wait > 0) timer = window.setTimeout(burst, wait);
  };
  if (id === "rain" || id === "heavy-rain" || id === "thunderstorm" || id === "fireplace" || id === "cafe" || id === "forest" || id === "keyboard") {
    timer = window.setTimeout(burst, id === "keyboard" ? 120 : 600);
  }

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

function closeDrop(context: AudioContext, destination: AudioNode, heavy: boolean) {
  const rate = context.sampleRate;
  const seconds = heavy ? 0.045 : 0.028;
  playNoise(context, destination, seconds, 0.22, 4800, (index) => {
    const n = Math.random() * 2 - 1;
    const click = Math.exp(-index / (rate * 0.0012));
    const body = Math.exp(-index / (rate * (heavy ? 0.012 : 0.007)));
    return n * (click * 0.45 + body * (0.35 + (heavy ? 0.25 : 0)));
  });
}

function pop(context: AudioContext, destination: AudioNode) {
  playNoise(context, destination, 0.02, 0.16, 6500, (index) => {
    const n = Math.random() * 2 - 1;
    return n * Math.exp(-index / (context.sampleRate * 0.0022));
  });
}

function clink(context: AudioContext, destination: AudioNode) {
  const now = context.currentTime;
  const base = 1200 + Math.random() * 900;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.04, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  for (const [index, ratio] of [1, 1.51, 2.27].entries()) {
    const osc = context.createOscillator();
    osc.type = "sine";
    osc.frequency.value = base * ratio;
    const partial = context.createGain();
    partial.gain.value = index === 0 ? 0.7 : 0.22;
    osc.connect(partial);
    partial.connect(gain);
    osc.start(now);
    osc.stop(now + 0.22);
  }
  gain.connect(destination);
  const delay = context.createDelay();
  delay.delayTime.value = 0.04;
  const echo = context.createGain();
  echo.gain.value = 0.28;
  gain.connect(delay);
  delay.connect(echo);
  echo.connect(destination);
}

function thunder(context: AudioContext, destination: AudioNode) {
  const seconds = 1.5 + Math.random() * 1.7;
  const distant = 0.12 + Math.random() * 0.16;
  playNoise(context, destination, seconds, distant, 1600, (index) => {
    const t = index / context.sampleRate;
    const n = Math.random() * 2 - 1;
    const attack = Math.min(1, t / 0.05);
    const decay = Math.exp(-t / 1.2);
    const roll = 0.7 + 0.3 * Math.sin(t * 8) * Math.exp(-t / 1.5);
    const crack = t < 0.02 ? (1 - t / 0.02) : 0;
    return n * (attack * decay * roll * 0.85 + crack * 0.4);
  });
}

function bird(context: AudioContext, destination: AudioNode) {
  const now = context.currentTime;
  const notes = 1 + Math.floor(Math.random() * 3);
  const base = 1900 + Math.random() * 1600;
  for (let note = 0; note < notes; note += 1) {
    const t = now + note * (0.08 + Math.random() * 0.05);
    const osc = context.createOscillator();
    osc.type = "sine";
    const start = base * (0.92 + Math.random() * 0.16);
    const rise = Math.random() > 0.35;
    osc.frequency.setValueAtTime(rise ? start : start * 1.28, t);
    osc.frequency.exponentialRampToValueAtTime(rise ? start * (1.18 + Math.random() * 0.2) : start, t + 0.07);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.028 + Math.random() * 0.016, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }
}

function keystroke(context: AudioContext, destination: AudioNode, heavy: boolean) {
  playNoise(context, destination, heavy ? 0.028 : 0.016, heavy ? 0.22 : 0.14, heavy ? 1800 : 7000, (index) => {
    const n = Math.random() * 2 - 1;
    const click = Math.exp(-index / (context.sampleRate * 0.0011));
    const thock = Math.exp(-index / (context.sampleRate * (heavy ? 0.01 : 0.0045)));
    return n * (click * 0.65 + thock * (heavy ? 0.8 : 0.35));
  });
}

function playNoise(
  context: AudioContext,
  destination: AudioNode,
  seconds: number,
  amount: number,
  cutoff: number,
  shape: (index: number, length: number) => number,
) {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let index = 0; index < length; index += 1) {
    data[index] = shape(index, length);
    peak = Math.max(peak, Math.abs(data[index]));
  }
  if (peak > 0) {
    const gain = 0.9 / peak;
    for (let index = 0; index < length; index += 1) data[index] *= gain;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(amount, now + Math.min(0.03, seconds * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(now);
  source.stop(now + seconds + 0.02);
}

let engine: SoundEngine | null = null;

export function getSoundEngine() {
  engine ??= new SoundEngine();
  return engine;
}
