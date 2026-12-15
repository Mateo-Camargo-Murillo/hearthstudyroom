const IMAGE_W = 1280;
const IMAGE_H = 720;
const SCALE = 2;
const SCENE_W = IMAGE_W * SCALE;
const SCENE_H = IMAGE_H * SCALE;

const MAIN_GLASS: Array<[number, number]> = [
  [690, 46],
  [860, 28],
  [1040, 14],
  [1168, 10],
  [1182, 96],
  [1188, 230],
  [1174, 370],
  [1150, 478],
  [1000, 496],
  [840, 480],
  [720, 458],
  [692, 420],
  [686, 170],
];

const VERT = `
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;
uniform sampler2D uPlate;
uniform sampler2D uGate;
uniform sampler2D uBase;
uniform sampler2D uDetail;
uniform float uNight;
uniform float uTime;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec4 gate = texture2D(uGate, vUv);
  float waterAmp = gate.r;
  float cover = gate.b;
  if (cover < 0.004 || waterAmp < gate.g) {
    gl_FragColor = vec4(0.0);
    return;
  }
  float x = vUv.x * 1280.0;
  float y = (1.0 - vUv.y) * 720.0;
  vec4 original = texture2D(uPlate, vUv);
  float depth = clamp((y - 300.0) / 145.0, 0.0, 1.0);
  float nearness = depth * 0.58 + depth * depth * 0.42;
  float reach = (0.5 + nearness * 4.4) * waterAmp * (1.0 + uNight * 0.9);
  float t = uTime;
  float phase = t * 0.78 + noise(vec2(x * 0.011, y * 0.017)) * 6.283 + noise(vec2(x * 0.031, y * 0.041)) * 2.1;
  float ax = noise(vec2(x * 0.023, y * 0.035) + vec2(t * 0.16, t * 0.05)) - 0.5;
  float ay = noise(vec2(x * 0.02 + 9.0, y * 0.03) + vec2(-t * 0.1, t * 0.08)) - 0.5;
  float dx = (sin(phase) * 0.32 + ax * 0.24) * reach;
  float dy = (sin(phase * 0.57 + 0.8) * 0.34 + ay * 0.26) * reach;
  vec2 shifted = vUv + vec2(dx / 1280.0, -dy / 720.0);
  vec2 detailUv = (floor(shifted * vec2(2560.0, 1440.0)) + 0.5) / vec2(2560.0, 1440.0);
  vec4 moved = texture2D(uDetail, detailUv);
  vec3 color = original.rgb;
  vec4 here = texture2D(uDetail, vUv);
  if (moved.a > 0.45 && here.a > 0.45 && abs(dx) + abs(dy) > 0.02) {
    color = original.rgb + (moved.rgb - here.rgb) * 0.42;
  }
  float luma = dot(original.rgb, vec3(0.299, 0.587, 0.114));
  float darkLift = mix(1.9, 1.0, smoothstep(0.08, 0.38, luma));
  float roll = noise(vec2(x * 0.008 - t * 0.12, y * 0.016 - t * 0.028)) - 0.5;
  float cross = noise(vec2(x * 0.02 + t * 0.065, y * 0.033 + t * 0.04)) - 0.5;
  float shade = roll * 0.7 + cross * 0.3;
  color *= 1.0 + shade * (0.09 + nearness * 0.12) * waterAmp * darkLift * (1.0 + uNight * 0.7);
  float shine = smoothstep(0.26, 0.8, luma);
  float glintField = noise(vec2(x * 0.03 - t * 0.26, y * 0.048 + t * 0.055));
  float glintB = noise(vec2(x * 0.052 + t * 0.17, y * 0.074 - t * 0.1));
  float glint = (glintField - 0.5) * 0.68 + (glintB - 0.5) * 0.32;
  color += original.rgb * shine * glint * (0.22 + nearness * 0.18) * waterAmp * darkLift;
  color += vec3(luma) * shine * max(glint, 0.0) * (0.015 + nearness * 0.02) * waterAmp;
  float moonlit = smoothstep(0.16, 0.56, luma);
  color += vec3(0.68, 0.74, 0.82) * moonlit * smoothstep(0.22, 0.64, glintField) * (0.7 + nearness * 0.4) * waterAmp * uNight;
  color += original.rgb * moonlit * glint * 1.35 * waterAmp * uNight;
  color *= 1.0 + shade * 0.28 * waterAmp * uNight;
  color += vec3(0.46, 0.52, 0.6) * (1.0 - moonlit) * (glint + 0.22) * (0.12 + nearness * 0.1) * waterAmp * uNight;
  color += vec3(0.38, 0.46, 0.56) * shade * (0.14 + nearness * 0.12) * waterAmp * uNight;
  color += (here.rgb - vec3(0.5)) * shade * (1.8 + nearness * 1.2) * waterAmp * uNight;
  vec2 px = vec2(1.0 / 3840.0, 1.0 / 2160.0);
  vec3 around = (
    texture2D(uPlate, vUv + vec2(px.x, 0.0)).rgb +
    texture2D(uPlate, vUv - vec2(px.x, 0.0)).rgb +
    texture2D(uPlate, vUv + vec2(0.0, px.y)).rgb +
    texture2D(uPlate, vUv - vec2(0.0, px.y)).rgb
  ) * 0.25;
  color += (original.rgb - around) * 0.85;
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), cover);
}
`;

export type OceanScene = {
  canvas: HTMLCanvasElement;
  clock: number;
  gl: WebGLRenderingContext | null;
  timeLoc: WebGLUniformLocation | null;
  nightLoc: WebGLUniformLocation | null;
  night: number;
  plate: ImageData | null;
  gate: Uint8ClampedArray | null;
  water: Int32Array | null;
  frame: ImageData | null;
  base: Uint8ClampedArray | null;
  detail: Uint8ClampedArray | null;
};

function clipGlass(pen: CanvasRenderingContext2D) {
  pen.beginPath();
  pen.moveTo(MAIN_GLASS[0][0], MAIN_GLASS[0][1]);
  for (let i = 1; i < MAIN_GLASS.length; i += 1) pen.lineTo(MAIN_GLASS[i][0], MAIN_GLASS[i][1]);
  pen.closePath();
  pen.rect(554, 52, 72, 356);
  pen.clip();
}

function waterMask(gate: Uint8ClampedArray) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const image = pen.createImageData(IMAGE_W, IMAGE_H);
  for (let index = 0; index < IMAGE_W * IMAGE_H; index += 1) {
    const offset = index * 4;
    if (gate[offset] < 8 || gate[offset] < gate[offset + 1]) continue;
    image.data[offset] = 255;
    image.data[offset + 1] = 255;
    image.data[offset + 2] = 255;
    image.data[offset + 3] = gate[offset + 2];
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

function createGpuScene(plate: HTMLCanvasElement, gate: Uint8ClampedArray, surface: WaterSurface, night: number): OceanScene | null {
  const canvas = document.createElement("canvas");
  canvas.width = 3200;
  canvas.height = 1800;
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  const program = link(gl, VERT, FRAG);
  if (!program) return null;
  gl.useProgram(program);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 0, 0,
    1, -1, 1, 0,
    -1, 1, 0, 1,
    1, 1, 1, 1,
  ]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "aPos");
  const uv = gl.getAttribLocation(program, "aUv");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);

  upload(gl, program, "uPlate", 0, plate);
  upload(gl, program, "uBase", 2, surface.base);
  upload(gl, program, "uDetail", 3, surface.detail);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const gateCanvas = document.createElement("canvas");
  gateCanvas.width = IMAGE_W;
  gateCanvas.height = IMAGE_H;
  const gatePen = gateCanvas.getContext("2d");
  if (!gatePen) return null;
  const gatePixels = new Uint8ClampedArray(gate.length);
  gatePixels.set(gate);
  gatePen.putImageData(new ImageData(gatePixels, IMAGE_W, IMAGE_H), 0, 0);
  upload(gl, program, "uGate", 1, gateCanvas);

  const timeLoc = gl.getUniformLocation(program, "uTime");
  const nightLoc = gl.getUniformLocation(program, "uNight");
  if (!timeLoc) return null;
  gl.uniform1f(timeLoc, 0);
  if (nightLoc) gl.uniform1f(nightLoc, night);
  return { canvas, clock: 0, gl, timeLoc, nightLoc, night, plate: null, gate: null, water: null, frame: null, base: null, detail: null };
}

function createCpuScene(plate: ImageData, gate: Uint8ClampedArray, surface: WaterSurface, night: number): OceanScene | null {
  const canvas = document.createElement("canvas");
  canvas.width = SCENE_W;
  canvas.height = SCENE_H;
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  const indices: number[] = [];
  for (let y = 0; y < SCENE_H; y += 1) {
    for (let x = 0; x < SCENE_W; x += 1) {
      if (!waterAt(gate, x, y)) continue;
      indices.push(y * SCENE_W + x);
    }
  }
  const scene: OceanScene = {
    canvas,
    clock: 0,
    gl: null,
    timeLoc: null,
    nightLoc: null,
    night,
    plate,
    gate,
    water: Int32Array.from(indices),
    frame: pen.createImageData(SCENE_W, SCENE_H),
    base: surface.baseData,
    detail: surface.detailData,
  };
  (scene as OceanScene & { mask?: HTMLCanvasElement }).mask = waterMask(gate);
  return scene;
}

export function createOceanScene(image: HTMLImageElement): OceanScene | null {
  const plate = document.createElement("canvas");
  plate.width = SCENE_W;
  plate.height = SCENE_H;
  const pen = plate.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, SCENE_W, SCENE_H);
  const frame = pen.getImageData(0, 0, SCENE_W, SCENE_H);
  const small = document.createElement("canvas");
  small.width = IMAGE_W;
  small.height = IMAGE_H;
  const smallPen = small.getContext("2d", { willReadFrequently: true });
  if (!smallPen) return null;
  smallPen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const sample = smallPen.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const gate = buildGate(sample.data);
  const surface = buildSurface(frame.data, gate);
  pen.putImageData(frame, 0, 0);
  const night = plateNight(sample.data);
  const sharp = document.createElement("canvas");
  sharp.width = image.naturalWidth || SCENE_W;
  sharp.height = image.naturalHeight || SCENE_H;
  const sharpPen = sharp.getContext("2d");
  if (sharpPen) sharpPen.drawImage(image, 0, 0);
  return createGpuScene(sharpPen ? sharp : plate, gate, surface, night) ?? createCpuScene(frame, gate, surface, night);
}

function waterAt(gate: Uint8ClampedArray, x: number, y: number) {
  const gx = Math.min(IMAGE_W - 1, Math.floor((x * IMAGE_W) / SCENE_W));
  const gy = Math.min(IMAGE_H - 1, Math.floor((y * IMAGE_H) / SCENE_H));
  const offset = (gy * IMAGE_W + gx) * 4;
  return gate[offset] >= 8 && gate[offset] >= gate[offset + 1];
}

function gateAt(gate: Uint8ClampedArray, x: number, y: number) {
  const gx = Math.min(IMAGE_W - 1, Math.floor((x * IMAGE_W) / SCENE_W));
  const gy = Math.min(IMAGE_H - 1, Math.floor((y * IMAGE_H) / SCENE_H));
  return (gy * IMAGE_W + gx) * 4;
}

function plateNight(pixels: Uint8ClampedArray) {
  let sum = 0;
  let count = 0;
  for (let y = 70; y < 220; y += 4) {
    for (let x = 760; x < 1120; x += 4) {
      const offset = (y * IMAGE_W + x) * 4;
      sum += (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      count += 1;
    }
  }
  return count > 0 && sum / count < 90 ? 1 : 0;
}

type WaterSurface = {
  base: HTMLCanvasElement;
  detail: HTMLCanvasElement;
  baseData: Uint8ClampedArray;
  detailData: Uint8ClampedArray;
};

function buildSurface(pixels: Uint8ClampedArray, gate: Uint8ClampedArray): WaterSurface {
  const blurred = blurPlate(pixels);
  const baseData = new Uint8ClampedArray(pixels.length);
  const detailData = new Uint8ClampedArray(pixels.length);
  for (let index = 0; index < SCENE_W * SCENE_H; index += 1) {
    const offset = index * 4;
    const x = index % SCENE_W;
    const y = (index / SCENE_W) | 0;
    const water = waterAt(gate, x, y);
    if (!water) {
      baseData[offset] = pixels[offset];
      baseData[offset + 1] = pixels[offset + 1];
      baseData[offset + 2] = pixels[offset + 2];
      baseData[offset + 3] = 255;
      detailData[offset + 3] = 0;
      continue;
    }
    for (let channel = 0; channel < 3; channel += 1) {
      const soft = blurred[index * 3 + channel];
      baseData[offset + channel] = Math.max(0, Math.min(255, Math.round(soft)));
      detailData[offset + channel] = Math.max(0, Math.min(255, Math.round(pixels[offset + channel] - soft + 128)));
    }
    baseData[offset + 3] = 255;
    detailData[offset + 3] = 255;
  }
  return {
    base: canvasFrom(baseData),
    detail: canvasFrom(detailData),
    baseData,
    detailData,
  };
}

function canvasFrom(data: Uint8ClampedArray) {
  const canvas = document.createElement("canvas");
  canvas.width = SCENE_W;
  canvas.height = SCENE_H;
  const pen = canvas.getContext("2d");
  if (pen) {
    const copy = new Uint8ClampedArray(data.length);
    copy.set(data);
    pen.putImageData(new ImageData(copy, SCENE_W, SCENE_H), 0, 0);
  }
  return canvas;
}

function blurPlate(pixels: Uint8ClampedArray) {
  const radius = 6 * SCALE;
  const horizontal = new Float32Array(SCENE_W * SCENE_H * 3);
  const blurred = new Float32Array(SCENE_W * SCENE_H * 3);
  for (let y = 0; y < SCENE_H; y += 1) {
    for (let x = 0; x < SCENE_W; x += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const xx = Math.max(0, Math.min(SCENE_W - 1, x + dx));
        const offset = (y * SCENE_W + xx) * 4;
        red += pixels[offset];
        green += pixels[offset + 1];
        blue += pixels[offset + 2];
        count += 1;
      }
      const out = (y * SCENE_W + x) * 3;
      horizontal[out] = red / count;
      horizontal[out + 1] = green / count;
      horizontal[out + 2] = blue / count;
    }
  }
  for (let y = 0; y < SCENE_H; y += 1) {
    for (let x = 0; x < SCENE_W; x += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const yy = Math.max(0, Math.min(SCENE_H - 1, y + dy));
        const offset = (yy * SCENE_W + x) * 3;
        red += horizontal[offset];
        green += horizontal[offset + 1];
        blue += horizontal[offset + 2];
        count += 1;
      }
      const out = (y * SCENE_W + x) * 3;
      blurred[out] = red / count;
      blurred[out + 1] = green / count;
      blurred[out + 2] = blue / count;
    }
  }
  return blurred;
}

function sampleDetail(detail: Uint8ClampedArray, x: number, y: number, out: Float32Array) {
  const offset = sampleOffset(Math.round(x), Math.round(y));
  if (detail[offset + 3] < 128) return false;
  out[0] = detail[offset];
  out[1] = detail[offset + 1];
  out[2] = detail[offset + 2];
  return true;
}

function sampleOffset(x: number, y: number) {
  const xx = Math.max(0, Math.min(SCENE_W - 1, x));
  const yy = Math.max(0, Math.min(SCENE_H - 1, y));
  return (yy * SCENE_W + xx) * 4;
}

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function drawCpuOcean(scene: OceanScene) {
  const plate = scene.plate;
  const gate = scene.gate;
  const water = scene.water;
  const frame = scene.frame;
  const base = scene.base;
  const detail = scene.detail;
  const pen = scene.canvas.getContext("2d");
  if (!plate || !gate || !water || !frame || !base || !detail || !pen) return;
  frame.data.fill(0);
  const time = scene.clock;
  const sampled = new Float32Array(3);
  for (let i = 0; i < water.length; i += 1) {
    const index = water[i];
    const x = index % SCENE_W;
    const y = (index / SCENE_W) | 0;
    const offset = index * 4;
    const px = x / SCALE;
    const py = y / SCALE;
    const gateOffset = gateAt(gate, x, y);
    const waterAmp = gate[gateOffset] / 255;
    const depth = Math.min(1, Math.max(0, (py - 300) / 145));
    const nearness = depth * 0.58 + depth * depth * 0.42;
    const reach = (0.5 + nearness * 4.4) * waterAmp * (1 + scene.night * 0.9);
    const phase = time * 0.78 + noise(px * 0.011, py * 0.017) * 6.283 + noise(px * 0.031, py * 0.041) * 2.1;
    const ax = noise(px * 0.023 + time * 0.16, py * 0.035 + time * 0.05) - 0.5;
    const ay = noise(px * 0.02 + 9 - time * 0.1, py * 0.03 + time * 0.08) - 0.5;
    const dx = (Math.sin(phase) * 0.32 + ax * 0.24) * reach;
    const dy = (Math.sin(phase * 0.57 + 0.8) * 0.34 + ay * 0.26) * reach;
    let red = plate.data[offset];
    let green = plate.data[offset + 1];
    let blue = plate.data[offset + 2];
    if (Math.abs(dx) + Math.abs(dy) > 0.02 && sampleDetail(detail, x + dx * SCALE, y + dy * SCALE, sampled)) {
      red = plate.data[offset] + (sampled[0] - detail[offset]) * 0.42;
      green = plate.data[offset + 1] + (sampled[1] - detail[offset + 1]) * 0.42;
      blue = plate.data[offset + 2] + (sampled[2] - detail[offset + 2]) * 0.42;
    }
    const luma = (plate.data[offset] * 0.299 + plate.data[offset + 1] * 0.587 + plate.data[offset + 2] * 0.114) / 255;
    const darkLift = luma >= 0.38 ? 1 : luma <= 0.08 ? 1.9 : 1.9 - ((luma - 0.08) / 0.3) * 0.9;
    const roll = noise(px * 0.008 - time * 0.12, py * 0.016 - time * 0.028) - 0.5;
    const cross = noise(px * 0.02 + time * 0.065, py * 0.033 + time * 0.04) - 0.5;
    const shade = roll * 0.7 + cross * 0.3;
    const gain = 1 + shade * (0.09 + nearness * 0.12) * waterAmp * darkLift * (1 + scene.night * 0.7);
    const shineT = luma <= 0.26 ? 0 : luma >= 0.8 ? 1 : (luma - 0.26) / 0.54;
    const shine = shineT * shineT * (3 - 2 * shineT);
    const glintField = noise(px * 0.03 - time * 0.26, py * 0.048 + time * 0.055);
    const glintB = noise(px * 0.052 + time * 0.17, py * 0.074 - time * 0.1);
    const glint = (glintField - 0.5) * 0.68 + (glintB - 0.5) * 0.32;
    const highlight = shine * glint * (0.22 + nearness * 0.18) * waterAmp * darkLift;
    const lift = luma * shine * Math.max(glint, 0) * (0.015 + nearness * 0.02) * waterAmp;
    const moonT = luma <= 0.16 ? 0 : luma >= 0.56 ? 1 : (luma - 0.16) / 0.4;
    const moonlit = scene.night ? moonT * moonT * (3 - 2 * moonT) : 0;
    const sparkleT3 = glintField <= 0.24 ? 0 : glintField >= 0.66 ? 1 : (glintField - 0.24) / 0.42;
    const sparkle = moonlit * sparkleT3 * sparkleT3 * (3 - 2 * sparkleT3) * (0.7 + nearness * 0.4) * waterAmp * scene.night;
    const moonGain = 1 + moonlit * glint * 1.35 * waterAmp * scene.night;
    const nightShade = 1 + shade * 0.28 * waterAmp * scene.night;
    const darkShimmer = (1 - moonlit) * (glint + 0.22) * (0.12 + nearness * 0.1) * waterAmp * scene.night;
    const nightRoll = shade * (0.14 + nearness * 0.12) * waterAmp * scene.night;
    const detailRoll = shade * (1.8 + nearness * 1.2) * waterAmp * scene.night;
    frame.data[offset] = Math.max(0, Math.min(255, ((red * gain + plate.data[offset] * highlight) * moonGain + lift * 255 + 173 * sparkle + 117 * darkShimmer + 97 * nightRoll + ((detail[offset] - 128) / 255) * detailRoll * 255) * nightShade));
    frame.data[offset + 1] = Math.max(0, Math.min(255, ((green * gain + plate.data[offset + 1] * highlight) * moonGain + lift * 255 + 189 * sparkle + 133 * darkShimmer + 117 * nightRoll + ((detail[offset + 1] - 128) / 255) * detailRoll * 255) * nightShade));
    frame.data[offset + 2] = Math.max(0, Math.min(255, ((blue * gain + plate.data[offset + 2] * highlight) * moonGain + lift * 255 + 209 * sparkle + 153 * darkShimmer + 143 * nightRoll + ((detail[offset + 2] - 128) / 255) * detailRoll * 255) * nightShade));
    frame.data[offset + 3] = gate[gateOffset + 2];
  }
  pen.putImageData(frame, 0, 0);
}

export function drawOcean(pen: CanvasRenderingContext2D, scene: OceanScene, dt: number) {
  scene.clock += dt;
  if (scene.gl && scene.timeLoc) {
    const { gl } = scene;
    gl.uniform1f(scene.timeLoc, scene.clock);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  } else {
    drawCpuOcean(scene);
  }
  pen.save();
  clipGlass(pen);
  pen.imageSmoothingEnabled = true;
  pen.imageSmoothingQuality = "high";
  pen.globalAlpha = 1;
  pen.drawImage(scene.canvas, 0, 0, IMAGE_W, IMAGE_H);
  pen.restore();
}

export function releaseOcean(scene: OceanScene | null) {
  scene?.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  if (!scene) return;
  scene.canvas.width = 0;
  scene.canvas.height = 0;
}

function upload(gl: WebGLRenderingContext, program: WebGLProgram, name: string, unit: number, source: HTMLCanvasElement) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.uniform1i(gl.getUniformLocation(program, name), unit);
}

function link(gl: WebGLRenderingContext, vert: string, frag: string) {
  const program = gl.createProgram();
  const vs = shader(gl, gl.VERTEX_SHADER, vert);
  const fs = shader(gl, gl.FRAGMENT_SHADER, frag);
  if (!program || !vs || !fs) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  return program;
}

function shader(gl: WebGLRenderingContext, type: number, source: string) {
  const compiled = gl.createShader(type);
  if (!compiled) return null;
  gl.shaderSource(compiled, source);
  gl.compileShader(compiled);
  if (!gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) return null;
  return compiled;
}

function buildGate(pixels: Uint8ClampedArray) {
  const sky = new Uint8Array(IMAGE_W * IMAGE_H);
  const water = new Uint8Array(IMAGE_W * IMAGE_H);
  const solid = new Uint8Array(IMAGE_W * IMAGE_H);
  let skyLum = 0;
  let skyCount = 0;
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!inGlass(x, y)) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (blocked(red, green, blue, x, y)) {
        solid[y * IMAGE_W + x] = 1;
        continue;
      }
      const horizon = horizonAt(x);
      const index = y * IMAGE_W + x;
      if (y < horizon - 3) {
        sky[index] = 1;
        skyLum += (red + green + blue) / 3;
        skyCount += 1;
      } else if (y > horizon + 5 && blue > red + 4 && blue > 18 && green > 12 && green < blue + 58) {
        water[index] = 1;
      }
    }
  }
  const held = dilate(solid, 6);
  for (let index = 0; index < held.length; index += 1) {
    if (!held[index]) continue;
    sky[index] = 0;
    water[index] = 0;
  }
  const night = skyCount > 1000 && skyLum / skyCount < 90;
  const skyDist = chamfer(sky);
  const waterDist = chamfer(water);
  const gate = new Uint8ClampedArray(IMAGE_W * IMAGE_H * 4);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      const offset = index * 4;
      const horizon = horizonAt(x);
      if (water[index]) {
        const below = y - (horizon + 4);
        const depth = Math.min(1, Math.max(0, below / 120));
        const amp = Math.min(1, Math.max(0.22, skyEase(depth) * Math.min(1, waterDist[index] / 9)));
        const cover = Math.min(1, waterDist[index] / 4.5) * Math.min(1, amp / 0.05);
        gate[offset] = Math.round(amp * 255);
        gate[offset + 2] = Math.round(cover * 255);
        gate[offset + 3] = 255;
      } else if (sky[index]) {
        const above = horizon - 4 - y;
        const lift = Math.min(1, Math.max(0, above / 96));
        const amp = lift * Math.min(1, skyDist[index] / 34);
        const cover = Math.min(1, skyDist[index] / 5) * Math.min(1, amp / 0.04);
        gate[offset + 1] = Math.round(amp * 255);
        gate[offset + 2] = Math.round(cover * 255);
        gate[offset + 3] = 255;
      }
    }
  }
  if (night) protectNight(pixels, sky, gate);
  return gate;
}

function protectNight(pixels: Uint8ClampedArray, sky: Uint8Array, gate: Uint8ClampedArray) {
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = 0; y < 320; y += 1) {
    for (let x = 640; x < 1220; x += 1) {
      if (!sky[y * IMAGE_W + x]) continue;
      const offset = (y * IMAGE_W + x) * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 168) continue;
      sumX += x;
      sumY += y;
      count += 1;
    }
  }
  const moonX = count > 20 ? sumX / count : -1;
  const moonY = count > 20 ? sumY / count : -1;
  const moonInner = 34;
  const moonOuter = 96;
  if (moonX > 0) {
    const r0 = Math.max(0, Math.floor(moonY - moonOuter));
    const r1 = Math.min(IMAGE_H - 1, Math.ceil(moonY + moonOuter));
    const c0 = Math.max(0, Math.floor(moonX - moonOuter));
    const c1 = Math.min(IMAGE_W - 1, Math.ceil(moonX + moonOuter));
    for (let y = r0; y <= r1; y += 1) {
      for (let x = c0; x <= c1; x += 1) {
        const dx = x - moonX;
        const dy = y - moonY;
        const dist = Math.hypot(dx, dy);
        if (dist > moonOuter) continue;
        const t = dist <= moonInner ? 0 : (dist - moonInner) / (moonOuter - moonInner);
        const keep = t * t * (3 - 2 * t);
        const offset = (y * IMAGE_W + x) * 4;
        gate[offset + 1] = Math.round(gate[offset + 1] * keep);
        gate[offset + 2] = Math.round(gate[offset + 2] * keep);
      }
    }
  }
  for (let y = 2; y < IMAGE_H - 2; y += 1) {
    for (let x = 2; x < IMAGE_W - 2; x += 1) {
      const index = y * IMAGE_W + x;
      if (!sky[index]) continue;
      if (moonX > 0 && Math.hypot(x - moonX, y - moonY) < moonOuter) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 72) continue;
      const around = (pixelLum(pixels, x - 2, y) + pixelLum(pixels, x + 2, y) + pixelLum(pixels, x, y - 2) + pixelLum(pixels, x, y + 2)) / 4;
      if (lum < around + 18) continue;
      const fill = dimNeighbor(pixels, x, y);
      pixels[offset] = fill[0];
      pixels[offset + 1] = fill[1];
      pixels[offset + 2] = fill[2];
      gate[offset + 1] = 0;
      gate[offset + 2] = 0;
    }
  }
}

function pixelLum(pixels: Uint8ClampedArray, x: number, y: number) {
  const offset = (y * IMAGE_W + x) * 4;
  return (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
}

function dimNeighbor(pixels: Uint8ClampedArray, x: number, y: number) {
  for (let yy = y - 3; yy <= y + 3; yy += 1) {
    for (let xx = x - 3; xx <= x + 3; xx += 1) {
      if (xx < 0 || yy < 0 || xx >= IMAGE_W || yy >= IMAGE_H) continue;
      const offset = (yy * IMAGE_W + xx) * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (lum < 80) return [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
    }
  }
  return [6, 24, 58];
}

function skyEase(depth: number) {
  return depth ** 0.68;
}

function inGlass(x: number, y: number) {
  if (x >= 554 && x <= 626 && y >= 52 && y <= 408) return true;
  let hit = false;
  for (let i = 0, j = MAIN_GLASS.length - 1; i < MAIN_GLASS.length; j = i, i += 1) {
    const [xi, yi] = MAIN_GLASS[i];
    const [xj, yj] = MAIN_GLASS[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0001) + xi) hit = !hit;
  }
  return hit;
}

function horizonAt(x: number) {
  if (x < 1000) return 287;
  return 287 - Math.min(1, (x - 1000) / 180) * 16;
}

function blocked(red: number, green: number, blue: number, x: number, y: number) {
  if (green > red + 4 && green >= blue && green > 42 && red < 185) return true;
  if (blue < 108 && red > blue + 24 && red > 55 && green > 35 && green < 190) return true;
  if (x < 660 && y > 300 && blue + 14 < Math.max(red, green) && blue < 190 && red > 90) return true;
  return false;
}

function dilate(mask: Uint8Array, radius: number) {
  const out = new Uint8Array(mask);
  const r2 = radius * radius;
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      if (!mask[y * IMAGE_W + x]) continue;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(IMAGE_H - 1, y + radius);
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(IMAGE_W - 1, x + radius);
      for (let yy = y0; yy <= y1; yy += 1) {
        for (let xx = x0; xx <= x1; xx += 1) {
          const dx = xx - x;
          const dy = yy - y;
          if (dx * dx + dy * dy <= r2) out[yy * IMAGE_W + xx] = 1;
        }
      }
    }
  }
  return out;
}

function chamfer(mask: Uint8Array) {
  const dist = new Float32Array(IMAGE_W * IMAGE_H);
  dist.fill(1e5);
  for (let index = 0; index < mask.length; index += 1) if (!mask[index]) dist[index] = 0;
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      if (dist[index] === 0) continue;
      let best = dist[index];
      if (x > 0) best = Math.min(best, dist[index - 1] + 1);
      if (y > 0) best = Math.min(best, dist[index - IMAGE_W] + 1);
      if (x > 0 && y > 0) best = Math.min(best, dist[index - IMAGE_W - 1] + 1.41);
      if (x + 1 < IMAGE_W && y > 0) best = Math.min(best, dist[index - IMAGE_W + 1] + 1.41);
      dist[index] = best;
    }
  }
  for (let y = IMAGE_H - 1; y >= 0; y -= 1) {
    for (let x = IMAGE_W - 1; x >= 0; x -= 1) {
      const index = y * IMAGE_W + x;
      if (dist[index] === 0) continue;
      let best = dist[index];
      if (x + 1 < IMAGE_W) best = Math.min(best, dist[index + 1] + 1);
      if (y + 1 < IMAGE_H) best = Math.min(best, dist[index + IMAGE_W] + 1);
      if (x + 1 < IMAGE_W && y + 1 < IMAGE_H) best = Math.min(best, dist[index + IMAGE_W + 1] + 1.41);
      if (x > 0 && y + 1 < IMAGE_H) best = Math.min(best, dist[index + IMAGE_W - 1] + 1.41);
      dist[index] = best;
    }
  }
  return dist;
}
