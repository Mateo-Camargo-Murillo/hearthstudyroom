import { MUSIC_PIECES, type MusicId } from "@/lib/music";

export type MusicEvent = {
  kind: "kick" | "snare" | "hat" | "chord" | "bass" | "note" | "pad";
  midi?: number;
  midis?: number[];
};

type Pattern = {
  bpm: number;
  swing: boolean;
  bars: number;
  kick: string;
  snare: string;
  hat: string;
  chords: number[][];
  bass: number[];
  arp: boolean;
  pad: boolean;
  chordEvery: number;
};

const PATTERNS: Record<MusicId, Pattern> = {
  "rainy-lofi": {
    bpm: 74,
    swing: false,
    bars: 4,
    kick: "x....x..",
    snare: "..x...x.",
    hat: "x.x.x.x.",
    chords: [
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [60, 64, 67, 71],
      [55, 59, 62, 64],
    ],
    bass: [45, 41, 48, 43],
    arp: false,
    pad: false,
    chordEvery: 8,
  },
  "cafe-jazz": {
    bpm: 96,
    swing: true,
    bars: 4,
    kick: "x.......",
    snare: "",
    hat: "x.x.x.x.",
    chords: [
      [50, 53, 57, 60],
      [55, 59, 62, 65],
      [48, 52, 55, 59],
      [57, 61, 64, 67],
    ],
    bass: [50, 55, 48, 57],
    arp: false,
    pad: false,
    chordEvery: 8,
  },
  "midnight-beats": {
    bpm: 82,
    swing: false,
    bars: 4,
    kick: "x..x.x..",
    snare: "..x...x.",
    hat: "xxxxxxxx",
    chords: [
      [52, 55, 59, 62],
      [48, 52, 55, 59],
      [43, 47, 50, 55],
      [50, 54, 57, 62],
    ],
    bass: [40, 36, 43, 38],
    arp: false,
    pad: false,
    chordEvery: 8,
  },
  "dreamy-piano": {
    bpm: 66,
    swing: false,
    bars: 4,
    kick: "",
    snare: "",
    hat: "",
    chords: [
      [60, 64, 67, 71],
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [55, 59, 62, 67],
    ],
    bass: [48, 45, 41, 43],
    arp: true,
    pad: true,
    chordEvery: 16,
  },
  "dark-academia": {
    bpm: 60,
    swing: false,
    bars: 4,
    kick: "x.......",
    snare: "",
    hat: "",
    chords: [
      [50, 53, 57],
      [46, 50, 53],
      [45, 48, 53],
      [48, 52, 55],
    ],
    bass: [38, 34, 41, 36],
    arp: false,
    pad: true,
    chordEvery: 8,
  },
  "peaceful-ambient": {
    bpm: 48,
    swing: false,
    bars: 4,
    kick: "",
    snare: "",
    hat: "",
    chords: [
      [53, 57, 60, 64, 69],
      [48, 55, 60, 64],
      [57, 60, 64, 67, 71],
      [43, 50, 55, 59, 62],
    ],
    bass: [41, 36, 45, 43],
    arp: false,
    pad: true,
    chordEvery: 16,
  },
};

export function eventsFor(id: MusicId, step: number): MusicEvent[] {
  const pattern = PATTERNS[id];
  const steps = pattern.bars * 8;
  const index = ((step % steps) + steps) % steps;
  const slot = index % 8;
  const bar = Math.floor(index / 8) % pattern.bars;
  const chord = pattern.chords[bar] ?? [];
  const events: MusicEvent[] = [];
  if (pattern.kick[slot] === "x") events.push({ kind: "kick" });
  if (pattern.snare[slot] === "x") events.push({ kind: "snare" });
  if (pattern.hat[slot] === "x") events.push({ kind: "hat" });
  if (slot === 0 && index % pattern.chordEvery === 0) {
    events.push({ kind: pattern.pad && !pattern.arp ? "pad" : "chord", midis: chord });
  }
  if (pattern.pad && pattern.arp && slot === 0) events.push({ kind: "pad", midis: chord });
  if (pattern.arp && chord.length > 0) {
    events.push({ kind: "note", midi: chord[index % chord.length] });
  }
  if (!pattern.arp && (slot === 0 || (id === "cafe-jazz" && slot % 2 === 0))) {
    const root = pattern.bass[bar] ?? chord[0];
    if (root != null) {
      const step = [0, 2, 4, 7][Math.floor(slot / 2)] ?? 0;
      const walk = id === "cafe-jazz" ? root + step : root;
      events.push({ kind: "bass", midi: walk });
    }
  }
  if (id === "dark-academia" && (slot === 0 || slot === 4) && chord[0] != null) {
    events.push({ kind: "note", midi: (chord[slot === 0 ? 0 : chord.length - 1] ?? chord[0]) + 12 });
  }
  if (id === "peaceful-ambient" && index === 12) events.push({ kind: "note", midi: 84 });
  return events;
}

export function pieceTempo(id: MusicId) {
  return PATTERNS[id].bpm;
}

export function startPiece(context: AudioContext, destination: AudioNode, id: MusicId) {
  const pattern = PATTERNS[id];
  const noise = noiseBuffer(context);
  let stopped = false;
  let step = 0;
  let nextTime = context.currentTime + 0.06;
  const eighth = 60 / pattern.bpm / 2;

  const tick = () => {
    if (stopped) return;
    if (nextTime < context.currentTime - 0.2) nextTime = context.currentTime + 0.05;
    const horizon = context.currentTime + 0.28;
    while (nextTime < horizon) {
      for (const event of eventsFor(id, step)) playEvent(context, destination, noise, nextTime, event, pattern);
      const swung = pattern.swing && step % 2 === 0 ? eighth * 1.34 : pattern.swing ? eighth * 0.66 : eighth;
      nextTime += swung;
      step += 1;
    }
  };

  tick();
  const timer = window.setInterval(tick, 90);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

export const MUSIC_IDS = MUSIC_PIECES.map((piece) => piece.id);

function playEvent(context: AudioContext, destination: AudioNode, noise: AudioBuffer, time: number, event: MusicEvent, pattern: Pattern) {
  if (event.kind === "kick") drum(context, destination, time, 150, 46, 0.42, 0.18);
  if (event.kind === "snare") {
    drum(context, destination, time, 180, 120, 0.16, 0.14);
    noiseHit(context, destination, noise, time, 1800, 0.12, 0.1);
  }
  if (event.kind === "hat") noiseHit(context, destination, noise, time, 6000, pattern.hat === "xxxxxxxx" ? 0.05 : 0.08, 0.05);
  if (event.kind === "chord" && event.midis) {
    for (const midi of event.midis) tone(context, destination, time, midi, 2.2, 0.1, "triangle");
  }
  if (event.kind === "pad" && event.midis) {
    for (const midi of event.midis) tone(context, destination, time, midi, 60 / pattern.bpm * 3.2, 0.07, "sine");
  }
  if (event.kind === "bass" && event.midi != null) tone(context, destination, time, event.midi, 0.45, 0.16, "sine");
  if (event.kind === "note" && event.midi != null) tone(context, destination, time, event.midi, 1.1, 0.1, "triangle");
}

function tone(context: AudioContext, destination: AudioNode, time: number, midi: number, duration: number, peak: number, type: OscillatorType) {
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(midiToFreq(midi), time);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(type === "sine" ? 900 : 1600, time);
  const gain = context.createGain();
  const attack = Math.min(0.04, duration * 0.2);
  const body = time + Math.max(attack + 0.05, duration * 0.72);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + attack);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.72), body);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  osc.start(time);
  osc.stop(time + duration + 0.05);
}

function drum(context: AudioContext, destination: AudioNode, time: number, from: number, to: number, peak: number, duration: number) {
  const osc = context.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, time);
  osc.frequency.exponentialRampToValueAtTime(to, time + duration);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

function noiseHit(context: AudioContext, destination: AudioNode, buffer: AudioBuffer, time: number, frequency: number, peak: number, duration: number) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = frequency;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(time);
  source.stop(time + duration + 0.02);
}

function noiseBuffer(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
  return buffer;
}

function midiToFreq(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12);
}
