import { ambienceBed } from "@/lib/audio/ambience";
import { startPiece } from "@/lib/audio/music";
import { fieldRecording, RECORDING_GAIN, soundUrl } from "@/lib/audio/recordings";
import type { MusicId } from "@/lib/music";
import type { SoundId } from "@/lib/sounds";

type Stop = () => void;

const MIX_CEILING = 0.9;

export function layerLoudness(master: number, sound: number, id: SoundId) {
  const capped = (value: number) => Math.min(1, Math.max(0, value));
  return capped(master) * capped(sound) * levelFor(id);
}

/** Keep the sum of the linear gains at or under the ceiling so a mix cannot clip. */
export function mixTrim(levels: number[]) {
  const sum = levels.reduce((total, level) => total + Math.max(0, level), 0);
  const scale = sum > MIX_CEILING ? MIX_CEILING / sum : 1;
  return levels.map((level) => Math.min(1, Math.max(0, level) * scale));
}

export class SoundEngine {
  private context: AudioContext | null = null;
  private clips = new Map<string, AmbienceClip>();
  private noise = new Map<string, { stop: Stop; gain: GainNode }>();
  private wanted = new Map<SoundId, number>();
  private masterLevel = 0.7;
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
    this.masterLevel = Math.min(1, Math.max(0, volume));
    this.applyLevels();
  }

  sync(active: { id: SoundId; volume: number }[], master: number) {
    this.masterLevel = Math.min(1, Math.max(0, master));
    const next = new Map<SoundId, number>();
    for (const sound of active) {
      if (sound.volume > 0.001) next.set(sound.id, sound.volume);
    }
    this.wanted = next;

    for (const [id, clip] of this.clips) {
      if (!next.has(id as SoundId)) {
        clip.stop();
        this.clips.delete(id);
      }
    }
    for (const [id, layer] of this.noise) {
      if (!next.has(id as SoundId)) {
        layer.stop();
        this.noise.delete(id);
      }
    }

    for (const [id, volume] of next) {
      if (id === "white-noise" || id === "brown-noise") {
        this.ensureNoise(id);
        continue;
      }
      const recording = fieldRecording(id);
      // A missing recording stays silent. Nothing synthetic is substituted.
      if (!recording) continue;
      if (this.clips.has(id)) continue;
      const clip = new AmbienceClip(soundUrl(recording.file), recording.fadeSeconds, () => {
        this.clips.delete(id);
      });
      this.clips.set(id, clip);
      clip.start();
    }
    this.applyLevels();
  }

  stop() {
    this.wanted.clear();
    for (const clip of this.clips.values()) clip.stop();
    this.clips.clear();
    for (const layer of this.noise.values()) layer.stop();
    this.noise.clear();
  }

  playMusic(id: MusicId, volume: number) {
    const context = this.ensure();
    const gain = this.ensureMusic(context);
    const next = Math.min(1, Math.max(0, volume)) * 0.85;
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setValueAtTime(next, context.currentTime);
    if (this.musicId === id && this.musicStop) return;
    this.musicStop?.();
    this.musicId = id;
    this.musicStop = startPiece(context, gain, id);
  }

  stopMusic() {
    this.musicStop?.();
    this.musicStop = null;
    this.musicId = null;
    if (this.musicGain && this.context) {
      this.musicGain.gain.cancelScheduledValues(this.context.currentTime);
      this.musicGain.gain.setValueAtTime(0, this.context.currentTime);
    }
  }

  chime() {
    const context = this.ensure();
    const now = context.currentTime;
    const gain = context.createGain();
    gain.connect(context.destination);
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

  private applyLevels() {
    const ids = [...this.wanted.keys()];
    const raw = ids.map((id) => layerLoudness(this.masterLevel, this.wanted.get(id) ?? 0, id));
    const trimmed = mixTrim(raw);
    ids.forEach((id, index) => {
      const level = trimmed[index] ?? 0;
      this.clips.get(id)?.setLevel(level);
      const noise = this.noise.get(id);
      if (noise && this.context) {
        noise.gain.gain.cancelScheduledValues(this.context.currentTime);
        noise.gain.gain.setValueAtTime(level, this.context.currentTime);
      }
    });
  }

  private ensureNoise(id: SoundId) {
    if (this.noise.has(id)) return;
    const context = this.ensure();
    const rendered = ambienceBed(id, context.sampleRate);
    if (!rendered) return;
    const buffer = context.createBuffer(2, rendered.left.length, context.sampleRate);
    buffer.getChannelData(0).set(rendered.left);
    buffer.getChannelData(1).set(rendered.right);
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(context.destination);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    const stop = () => {
      const time = context.currentTime;
      gain.gain.cancelScheduledValues(time);
      gain.gain.setValueAtTime(gain.gain.value, time);
      gain.gain.setTargetAtTime(0.0001, time, 0.12);
      window.setTimeout(() => {
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
        try {
          gain.disconnect();
        } catch {
          // Already disconnected.
        }
      }, 700);
    };
    this.noise.set(id, { stop, gain });
  }

  private ensure() {
    if (!this.context) {
      const context = new AudioContext();
      this.context = context;
    }
    return this.context;
  }

  private ensureMusic(context: AudioContext) {
    if (this.musicGain) return this.musicGain;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(context.destination);
    this.musicGain = gain;
    return gain;
  }
}

class AmbienceClip {
  private primary: HTMLAudioElement;
  private secondary: HTMLAudioElement;
  private usingPrimary = true;
  private level = 0;
  private handoff = false;
  private stopped = false;
  private introduced = false;
  private timer = 0;

  constructor(
    url: string,
    private fadeSeconds: number,
    private onEnded: () => void,
  ) {
    this.primary = this.element(url);
    this.secondary = this.element(url);
  }

  start() {
    const audio = this.active;
    audio.volume = 0;
    void audio.play().catch(() => this.fail());
    this.timer = window.setInterval(() => this.watch(), 200);
  }

  setLevel(level: number) {
    this.level = level;
    if (this.stopped || this.handoff) return;
    if (!this.introduced) {
      this.introduced = true;
      this.fade(this.active, 0, level, 800);
      return;
    }
    this.active.volume = level;
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    window.clearInterval(this.timer);
    const fromPrimary = this.primary.volume;
    const fromSecondary = this.secondary.volume;
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / 500);
      this.primary.volume = fromPrimary * (1 - t);
      this.secondary.volume = fromSecondary * (1 - t);
      if (t < 1) {
        requestAnimationFrame(step);
        return;
      }
      this.release(this.primary);
      this.release(this.secondary);
    };
    requestAnimationFrame(step);
  }

  private get active() {
    return this.usingPrimary ? this.primary : this.secondary;
  }

  private get idle() {
    return this.usingPrimary ? this.secondary : this.primary;
  }

  private element(url: string) {
    const audio = new Audio();
    audio.preload = "auto";
    audio.src = url;
    audio.loop = false;
    audio.volume = 0;
    audio.addEventListener("error", () => {
      if (!this.stopped) this.fail();
    });
    audio.addEventListener("ended", () => {
      if (!this.stopped && audio === this.active && !this.handoff) this.beginHandoff();
    });
    return audio;
  }

  private watch() {
    const audio = this.active;
    if (this.stopped || this.handoff || !Number.isFinite(audio.duration) || audio.duration < 1) return;
    if (audio.duration - audio.currentTime <= this.fadeSeconds) this.beginHandoff();
  }

  private beginHandoff() {
    if (this.handoff || this.stopped) return;
    this.handoff = true;
    const outgoing = this.active;
    const incoming = this.idle;
    incoming.currentTime = 0;
    incoming.volume = 0;
    void incoming.play().then(() => {
      if (this.stopped) return;
      const from = outgoing.volume;
      const started = performance.now();
      const ms = Math.max(200, this.fadeSeconds * 1000);
      const step = (now: number) => {
        if (this.stopped) return;
        const t = Math.min(1, (now - started) / ms);
        outgoing.volume = from * (1 - t);
        incoming.volume = this.level * t;
        if (t < 1) {
          requestAnimationFrame(step);
          return;
        }
        outgoing.pause();
        try {
          outgoing.currentTime = 0;
        } catch {
          // The element can reject a seek before metadata arrives.
        }
        this.usingPrimary = incoming === this.primary;
        this.handoff = false;
        this.active.volume = this.level;
      };
      requestAnimationFrame(step);
    }).catch(() => {
      // Keep the take running if the overlap play is blocked. One element, looping.
      outgoing.loop = true;
      this.handoff = false;
    });
  }

  private fade(audio: HTMLAudioElement, from: number, to: number, ms: number) {
    const started = performance.now();
    const step = (now: number) => {
      if (this.stopped || this.handoff) return;
      const t = Math.min(1, (now - started) / ms);
      audio.volume = from + (to - from) * t;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private fail() {
    if (this.stopped) return;
    this.stopped = true;
    window.clearInterval(this.timer);
    this.release(this.primary);
    this.release(this.secondary);
    this.onEnded();
  }

  private release(audio: HTMLAudioElement) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
}

function levelFor(id: SoundId) {
  if (id === "white-noise" || id === "brown-noise") return 0.28;
  return RECORDING_GAIN;
}

let engine: SoundEngine | null = null;

export function getSoundEngine() {
  engine ??= new SoundEngine();
  return engine;
}
