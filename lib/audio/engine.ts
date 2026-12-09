import { ambienceBed } from "@/lib/audio/ambience";
import { makeSeamlessLoop } from "@/lib/audio/loop-buffer";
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

/**
 * Field recording played through a looping AudioBufferSourceNode.
 * The buffer is pre-crossfaded so BufferSource.loop has no audible join.
 * HTMLAudioElement handoffs were dropping silent after a few cycles when
 * AAC duration/ended events misbehaved or the tab was backgrounded.
 */
class AmbienceClip {
  private gain: GainNode;
  private source: AudioBufferSourceNode | null = null;
  private loopBuffer: AudioBuffer | null = null;
  private load: Promise<void> | null = null;
  private level = 0;
  private wanted = true;
  private offset = 0;
  private startedAt = 0;
  private introduced = false;

  constructor(
    private context: AudioContext,
    private url: string,
    private fadeSeconds: number,
    private buffers: Map<string, AudioBuffer>,
    private onFailed: () => void,
  ) {
    this.gain = context.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(context.destination);
  }

  start() {
    this.wanted = true;
    if (!this.load) this.load = this.decodeAndStart().finally(() => {
      this.load = null;
    });
    return this.load;
  }

  private async decodeAndStart() {
    try {
      let raw = this.buffers.get(this.url);
      if (!raw) {
        const response = await fetch(this.url);
        if (!response.ok) throw new Error(`Failed to load ${this.url}`);
        const bytes = await response.arrayBuffer();
        raw = await this.context.decodeAudioData(bytes.slice(0));
        this.buffers.set(this.url, raw);
      }
      if (!this.wanted) return;
      this.loopBuffer = makeSeamlessLoop(raw, this.fadeSeconds, this.context);
      this.startSource(this.offset);
      this.applyLevel(true);
    } catch {
      if (this.wanted) this.onFailed();
    }
  }

  private startSource(offsetSeconds: number) {
    if (!this.loopBuffer) return;
    this.stopSource(false);
    const source = this.context.createBufferSource();
    source.buffer = this.loopBuffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = this.loopBuffer.duration;
    source.connect(this.gain);
    const duration = this.loopBuffer.duration;
    const safeOffset = ((offsetSeconds % duration) + duration) % duration;
    source.start(0, safeOffset);
    this.source = source;
    this.startedAt = this.context.currentTime - safeOffset;
    this.offset = safeOffset;
  }

  setLevel(level: number) {
    this.level = Math.max(0, Math.min(1, level));
    this.applyLevel(!this.introduced);
  }

  private applyLevel(softIn: boolean) {
    const now = this.context.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    if (softIn) {
      this.introduced = true;
      this.gain.gain.setValueAtTime(Math.max(this.gain.gain.value, 0.0001), now);
      this.gain.gain.setTargetAtTime(Math.max(this.level, 0.0001), now, 0.18);
      return;
    }
    this.gain.gain.setTargetAtTime(Math.max(this.level, 0.0001), now, 0.05);
  }

  bookmark() {
    if (!this.loopBuffer || !this.source) return;
    const elapsed = this.context.currentTime - this.startedAt;
    const duration = this.loopBuffer.duration;
    this.offset = ((elapsed % duration) + duration) % duration;
  }

  /** Restart the buffer source after the browser suspends or stalls playback. */
  revive(force = false) {
    if (!this.wanted || !this.loopBuffer) return;
    if (!force && this.source) return;
    this.bookmark();
    this.startSource(this.offset);
    this.applyLevel(false);
  }

  stop() {
    this.wanted = false;
    this.bookmark();
    const now = this.context.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(Math.max(this.gain.gain.value, 0.0001), now);
    this.gain.gain.setTargetAtTime(0.0001, now, 0.08);
    const source = this.source;
    this.source = null;
    window.setTimeout(() => {
      try {
        source?.stop();
      } catch {
        /* already stopped */
      }
      try {
        this.gain.disconnect();
      } catch {
        /* already disconnected */
      }
    }, 500);
  }

  private stopSource(disconnectGain: boolean) {
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
    if (disconnectGain) {
      try {
        this.gain.disconnect();
      } catch {
        /* already disconnected */
      }
    }
  }
}

export class SoundEngine {
  private context: AudioContext | null = null;
  private clips = new Map<string, AmbienceClip>();
  private noise = new Map<string, { stop: Stop; gain: GainNode; revive: () => void }>();
  private wanted = new Map<SoundId, number>();
  private masterLevel = 0.7;
  private musicGain: GainNode | null = null;
  private musicId: MusicId | null = null;
  private musicStop: Stop | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private watching = false;
  private watchdog = 0;
  private lastContextTime = 0;
  private stallTicks = 0;

  contextState() {
    return this.context?.state ?? "none";
  }

  async resume() {
    const context = this.ensure();
    if (context.state !== "running") await context.resume();
    this.reviveAll(false);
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

    for (const [id] of next) {
      if (id === "white-noise" || id === "brown-noise") {
        this.ensureNoise(id);
        continue;
      }
      const recording = fieldRecording(id);
      // A missing recording stays silent. Nothing synthetic is substituted.
      if (!recording) continue;
      if (this.clips.has(id)) continue;
      const clip = new AmbienceClip(
        this.ensure(),
        soundUrl(recording.file),
        recording.fadeSeconds,
        this.buffers,
        () => {
          this.clips.delete(id);
        },
      );
      this.clips.set(id, clip);
      void clip.start();
    }
    this.applyLevels();
    this.armWatchdog();
  }

  stop() {
    this.wanted.clear();
    for (const clip of this.clips.values()) clip.stop();
    this.clips.clear();
    for (const layer of this.noise.values()) layer.stop();
    this.noise.clear();
    this.disarmWatchdog();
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

    let source: AudioBufferSourceNode | null = null;
    const start = () => {
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start();
    };
    start();

    const stop = () => {
      const time = context.currentTime;
      gain.gain.cancelScheduledValues(time);
      gain.gain.setValueAtTime(gain.gain.value, time);
      gain.gain.setTargetAtTime(0.0001, time, 0.12);
      window.setTimeout(() => {
        try {
          source?.stop();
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

    this.noise.set(id, {
      stop,
      gain,
      revive: () => {
        try {
          source?.stop();
        } catch {
          /* ignore */
        }
        start();
      },
    });
  }

  private reviveAll(force: boolean) {
    for (const clip of this.clips.values()) clip.revive(force);
    if (force) {
      for (const layer of this.noise.values()) layer.revive();
    }
  }

  private armWatchdog() {
    this.watchLifecycle();
    if (this.watchdog || typeof window === "undefined") return;
    this.lastContextTime = this.context?.currentTime ?? 0;
    this.stallTicks = 0;
    this.watchdog = window.setInterval(() => {
      if (this.wanted.size === 0 || !this.context) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (this.context.state !== "running") {
        void this.context.resume().then(() => this.reviveAll(true));
        return;
      }
      const now = this.context.currentTime;
      if (Math.abs(now - this.lastContextTime) < 0.001) {
        this.stallTicks += 1;
        if (this.stallTicks >= 2) {
          this.reviveAll(true);
          this.stallTicks = 0;
        }
      } else {
        this.stallTicks = 0;
      }
      this.lastContextTime = now;
    }, 2500);
  }

  private disarmWatchdog() {
    if (!this.watchdog) return;
    window.clearInterval(this.watchdog);
    this.watchdog = 0;
  }

  private watchLifecycle() {
    if (this.watching || typeof document === "undefined") return;
    this.watching = true;
    const onVisible = () => {
      void this.resume().then(() => this.reviveAll(true));
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") onVisible();
    });
    window.addEventListener("focus", onVisible);
    this.context?.addEventListener("statechange", () => {
      if (this.context?.state === "running") this.reviveAll(true);
    });
  }

  private ensure() {
    if (!this.context) {
      const context = new AudioContext();
      this.context = context;
      this.watchLifecycle();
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

function levelFor(id: SoundId) {
  if (id === "white-noise" || id === "brown-noise") return 0.28;
  return RECORDING_GAIN;
}

let engine: SoundEngine | null = null;

export function getSoundEngine() {
  engine ??= new SoundEngine();
  return engine;
}
