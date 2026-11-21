import type { SoundId } from "@/lib/sounds";

export type StereoBed = {
  left: Float32Array;
  right: Float32Array;
};

const BED_SECONDS: Partial<Record<SoundId, number>> = {
  rain: 12,
  "heavy-rain": 12,
  thunderstorm: 12,
  ocean: 24,
  wind: 20,
  fireplace: 14,
  cafe: 16,
  forest: 12,
  "white-noise": 8,
  "brown-noise": 8,
};

/** A looped stereo bed. Keyboard, birds, thunder cracks, and cup clinks are played live. */
export function ambienceBed(id: SoundId, sampleRate: number): StereoBed | null {
  const seconds = BED_SECONDS[id];
  if (!seconds) return null;
  const fade = Math.floor(sampleRate * 0.08);
  const length = Math.floor(sampleRate * seconds);
  const total = length + fade;
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  if (id === "rain") pour(left, right, sampleRate, 26, 420, 5200, 0.16);
  else if (id === "heavy-rain" || id === "thunderstorm") pour(left, right, sampleRate, 78, 240, 4200, 0.28);
  else if (id === "ocean") surf(left, right, sampleRate, seconds);
  else if (id === "wind") gale(left, right, sampleRate, seconds);
  else if (id === "fireplace") hearth(left, right, sampleRate);
  else if (id === "cafe") room(left, right, sampleRate);
  else if (id === "forest") air(left, right, sampleRate);
  else if (id === "white-noise") hiss(left, right, 1);
  else if (id === "brown-noise") hiss(left, right, 0);
  const rms = id === "forest" ? 0.05 : id === "cafe" ? 0.07 : id === "white-noise" || id === "brown-noise" ? 0.12 : 0.11;
  level(left, right, rms);
  seal(left, right, length, fade);
  return { left: left.slice(0, length), right: right.slice(0, length) };
}

function pour(
  left: Float32Array,
  right: Float32Array,
  rate: number,
  dropsPerSecond: number,
  bedLow: number,
  bedHigh: number,
  bedAmount: number,
) {
  const seconds = left.length / rate;
  const count = Math.floor(dropsPerSecond * seconds);
  for (let drop = 0; drop < count; drop += 1) {
    const start = Math.floor(Math.random() * left.length);
    const size = Math.random();
    const pan = Math.random();
    const ms = 0.003 + size * 0.014;
    const dur = Math.max(2, Math.floor(rate * ms));
    const amp = 0.08 + size * size * 0.9;
    const tone = 7000 - size * 5200;
    const body = lowpass(tone, rate);
    for (let i = 0; i < dur; i += 1) {
      const env = Math.exp(-i / (dur * (0.28 + size * 0.2)));
      const sample = body(Math.random() * 2 - 1) * env * amp;
      mix(left, right, (start + i) % left.length, sample, pan);
    }
    const click = (Math.random() * 2 - 1) * amp * (0.25 + size * 0.35);
    mix(left, right, start, click, pan);
  }
  const washL = band(bedLow, bedHigh, rate);
  const washR = band(bedLow, bedHigh, rate);
  const pinkL = pink();
  const pinkR = pink();
  for (let i = 0; i < left.length; i += 1) {
    left[i] += washL(pinkL()) * bedAmount;
    right[i] += washR(pinkR()) * bedAmount;
  }
}

function surf(left: Float32Array, right: Float32Array, rate: number, seconds: number) {
  const hushL = lowpass(500, rate);
  const hushR = lowpass(520, rate);
  for (let i = 0; i < left.length; i += 1) {
    left[i] += hushL(Math.random() * 2 - 1) * 0.08;
    right[i] += hushR(Math.random() * 2 - 1) * 0.08;
  }
  const gap = 7.2;
  for (let at = 0; at < seconds + 2; at += gap) {
    wave(left, right, rate, Math.floor(((at + Math.random() * 0.8) % (seconds + 0.5)) * rate), 5.4 + Math.random() * 1.6);
  }
}

function wave(left: Float32Array, right: Float32Array, rate: number, start: number, duration: number) {
  const lowL = lowpass(260, rate);
  const lowR = lowpass(280, rate);
  const foamL = band(900, 3200, rate);
  const foamR = band(900, 3400, rate);
  const samples = Math.floor(duration * rate);
  for (let i = 0; i < samples; i += 1) {
    const t = i / samples;
    const swell = Math.sin(Math.PI * Math.min(1, t / 0.72)) ** 1.35 * Math.exp(-Math.max(0, t - 0.55) * 2.2);
    const foam = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.28) / 0.62))) ** 1.1;
    const idx = (start + i) % left.length;
    const rumble = (lowL(Math.random() * 2 - 1) + lowR(Math.random() * 2 - 1)) * 0.55 * swell;
    left[idx] += rumble;
    right[idx] += rumble * 0.92;
    left[idx] += foamL(Math.random() * 2 - 1) * foam * 0.28;
    right[idx] += foamR(Math.random() * 2 - 1) * foam * 0.32;
  }
}

function gale(left: Float32Array, right: Float32Array, rate: number, seconds: number) {
  const period = Math.floor(rate * seconds);
  const gust = loopCurve(left.length, period, 7, 0.22, 1);
  const lowL = lowpass(420, rate);
  const lowR = lowpass(460, rate);
  const airL = band(1400, 5200, rate);
  const airR = band(1600, 5400, rate);
  for (let i = 0; i < left.length; i += 1) {
    const push = gust[i % gust.length];
    left[i] += lowL(Math.random() * 2 - 1) * (0.25 + push * 0.75);
    right[i] += lowR(Math.random() * 2 - 1) * (0.25 + push * 0.7);
    left[i] += airL(Math.random() * 2 - 1) * (0.04 + push * 0.12);
    right[i] += airR(Math.random() * 2 - 1) * (0.05 + push * 0.14);
  }
}

function hearth(left: Float32Array, right: Float32Array, rate: number) {
  const roarL = lowpass(280, rate);
  const roarR = lowpass(300, rate);
  const breath = loopCurve(left.length, left.length, 5, 0.75, 1);
  const brownL = brown();
  const brownR = brown();
  for (let i = 0; i < left.length; i += 1) {
    left[i] += roarL(brownL()) * 0.55 * breath[i];
    right[i] += roarR(brownR()) * 0.55 * breath[i];
  }
  const clusters = Math.floor(left.length / rate * 3.2);
  for (let cluster = 0; cluster < clusters; cluster += 1) {
    crackle(left, right, rate, Math.floor(Math.random() * left.length), 0.15 + Math.random() * 0.55);
  }
}

function room(left: Float32Array, right: Float32Array, rate: number) {
  const toneL = lowpass(320, rate);
  const toneR = lowpass(340, rate);
  for (let i = 0; i < left.length; i += 1) {
    left[i] += toneL(Math.random() * 2 - 1) * 0.04;
    right[i] += toneR(Math.random() * 2 - 1) * 0.04;
  }
  const voiceL = band(180, 900, rate);
  const voiceR = band(200, 1100, rate);
  let open = 0;
  let until = 0;
  for (let i = 0; i < left.length; i += 1) {
    if (i >= until) {
      open = Math.random() > 0.42 ? 0.4 + Math.random() * 0.6 : 0;
      until = i + Math.floor(rate * (0.06 + Math.random() * 0.16));
    }
    const syllable = open * (0.65 + 0.35 * Math.sin(i / rate * 18));
    left[i] += voiceL(Math.random() * 2 - 1) * syllable * 0.16;
    right[i] += voiceR(Math.random() * 2 - 1) * syllable * 0.16;
  }
}

function air(left: Float32Array, right: Float32Array, rate: number) {
  const leavesL = band(700, 2800, rate);
  const leavesR = band(800, 3000, rate);
  const gust = loopCurve(left.length, left.length, 4, 0.4, 1);
  for (let i = 0; i < left.length; i += 1) {
    left[i] += leavesL(Math.random() * 2 - 1) * 0.2 * gust[i];
    right[i] += leavesR(Math.random() * 2 - 1) * 0.2 * gust[i];
  }
}

function hiss(left: Float32Array, right: Float32Array, white: number) {
  const nextL = white ? () => Math.random() * 2 - 1 : brown();
  const nextR = white ? () => Math.random() * 2 - 1 : brown();
  for (let i = 0; i < left.length; i += 1) {
    const shared = white ? 0 : (nextL() + nextR()) * 0.35;
    left[i] = white ? nextL() : shared + nextL() * 0.15;
    right[i] = white ? nextR() : shared + nextR() * 0.15;
  }
}

function crackle(left: Float32Array, right: Float32Array, rate: number, start: number, amp: number) {
  const pops = 2 + Math.floor(Math.random() * 4);
  for (let pop = 0; pop < pops; pop += 1) {
    const at = start + Math.floor(Math.random() * rate * 0.07);
    const dur = Math.max(2, Math.floor(rate * (0.0015 + Math.random() * 0.007)));
    const snap = highpass(1600 + Math.random() * 2400, rate);
    const pan = 0.25 + Math.random() * 0.5;
    const loud = amp * (0.4 + Math.random() * 0.6);
    for (let i = 0; i < dur; i += 1) {
      const env = Math.exp(-i / (dur * 0.22));
      mix(left, right, (at + i) % left.length, snap(Math.random() * 2 - 1) * env * loud, pan);
    }
  }
}

function mix(left: Float32Array, right: Float32Array, index: number, sample: number, pan: number) {
  left[index] += sample * (1 - pan);
  right[index] += sample * pan;
}

function seal(left: Float32Array, right: Float32Array, length: number, fade: number) {
  for (const data of [left, right]) {
    for (let i = 0; i < fade; i += 1) {
      const weight = i / fade;
      data[i] = data[length + i] * (1 - weight) + data[i] * weight;
    }
  }
}

function level(left: Float32Array, right: Float32Array, rmsTarget: number) {
  let sum = 0;
  const count = left.length + right.length;
  for (let i = 0; i < left.length; i += 1) sum += left[i] * left[i] + right[i] * right[i];
  const rms = Math.sqrt(sum / count) || 1;
  const gain = rmsTarget / rms;
  for (let i = 0; i < left.length; i += 1) {
    left[i] = Math.tanh(left[i] * gain);
    right[i] = Math.tanh(right[i] * gain);
  }
}

function loopCurve(total: number, period: number, points: number, min: number, max: number) {
  const keys = Array.from({ length: points }, () => min + Math.random() * (max - min));
  const curve = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const x = ((i % period) / period) * points;
    const a = Math.floor(x) % points;
    const b = (a + 1) % points;
    const t = x - Math.floor(x);
    const smooth = t * t * (3 - 2 * t);
    curve[i] = keys[a] * (1 - smooth) + keys[b] * smooth;
  }
  return curve;
}

function lowpass(cutoff: number, rate: number) {
  const keep = Math.exp((-2 * Math.PI * cutoff) / rate);
  let last = 0;
  return (sample: number) => {
    last = (1 - keep) * sample + keep * last;
    return last;
  };
}

function highpass(cutoff: number, rate: number) {
  const keep = Math.exp((-2 * Math.PI * cutoff) / rate);
  let lastY = 0;
  let lastX = 0;
  return (sample: number) => {
    const next = keep * (lastY + sample - lastX);
    lastY = next;
    lastX = sample;
    return next;
  };
}

function band(low: number, high: number, rate: number) {
  const hi = highpass(low, rate);
  const lo = lowpass(high, rate);
  return (sample: number) => lo(hi(sample));
}

function pink() {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  return () => {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    return sample * 0.11;
  };
}

function brown() {
  let last = 0;
  return () => {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    return Math.max(-1, Math.min(1, last * 3.5));
  };
}
