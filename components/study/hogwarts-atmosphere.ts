const IMAGE_W = 1280;
const IMAGE_H = 720;
const DAY_PLATE = "/rooms/hogwarts-picnic-day.jpg";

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
uniform float uTime;
varying vec2 vUv;

void main() {
  vec4 gate = texture2D(uGate, vUv);
  float waterAmp = gate.r;
  float skyAmp = gate.g;
  float cover = gate.b;
  if (cover < 0.004) {
    gl_FragColor = vec4(0.0);
    return;
  }
  float x = vUv.x * 1280.0;
  float y = (1.0 - vUv.y) * 720.0;
  vec3 color;
  if (waterAmp >= skyAmp) {
    float amp = waterAmp * 3.1;
    float ox = sin(x * 0.052 + y * 0.11 - uTime * 0.82) * amp * 0.7
      + sin(x * 0.12 - y * 0.045 + uTime * 0.5) * amp * 0.3;
    float oy = sin(x * 0.034 + y * 0.08 + uTime * 0.6) * amp * 0.5
      + sin(y * 0.17 - uTime * 0.31) * amp * 0.16;
    float sx = clamp(x - ox, 0.0, 1279.0);
    float sy = clamp(y - oy, 0.0, 719.0);
    vec2 sampleUv = vec2(sx / 1280.0, 1.0 - sy / 720.0);
    if (texture2D(uGate, sampleUv).r < 0.06) sampleUv = vUv;
    color = texture2D(uPlate, sampleUv).rgb;
  } else {
    float travel = sin(uTime * 0.05) * 0.7 + sin(uTime * 0.017 + 0.8) * 0.3;
    float drift = travel * (8.0 + 28.0 * skyAmp) + sin(y * 0.02 + uTime * 0.04) * 3.0 * skyAmp;
    float bob = sin(uTime * 0.07 + x * 0.01) * (0.4 + 0.8 * skyAmp);
    float sx = clamp(x - drift, 0.0, 1279.0);
    float sy = clamp(y - bob, 0.0, 719.0);
    vec2 sampleUv = vec2(sx / 1280.0, 1.0 - sy / 720.0);
    float sourceSky = texture2D(uGate, sampleUv).g;
    vec3 base = texture2D(uBase, vUv).rgb;
    vec3 encoded = texture2D(uDetail, sourceSky > 0.12 ? sampleUv : vUv).rgb;
    vec3 detail = (encoded - vec3(0.50196)) * smoothstep(0.05, 0.22, skyAmp);
    color = clamp(base + detail, 0.0, 1.0);
  }
  gl_FragColor = vec4(color, cover);
}
`;

export type HogwartsScene = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  clock: number;
  timeLoc: WebGLUniformLocation;
};

type GateField = {
  sky: Uint8Array;
  waterAmp: Uint8Array;
  skyAmp: Uint8Array;
  cover: Uint8Array;
};

let gateTask: Promise<GateField | null> | null = null;

export function hogwartsDaySky(red: number, green: number, blue: number, y: number) {
  if (y > 300) return false;
  const lum = (red + green + blue) / 3;
  const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
  if (blue > red + 22 && blue > green + 8 && blue > 130) return true;
  if (lum > 188 && chroma < 42 && y < 230 && blue > 140) return true;
  return false;
}

export function hogwartsDayWater(red: number, green: number, blue: number, y: number) {
  if (y < 300 || y > 478) return false;
  if (green > red + 12 && green > blue) return false;
  return blue > red + 16 && blue > green - 2 && blue > 55 && green < 175;
}

/** Original plate left untouched around every spire, flag, and ridge. */
export const HOGWARTS_SKY_STILL = 12;

export function hogwartsSkyMotion(distanceFromStructure: number) {
  if (distanceFromStructure <= HOGWARTS_SKY_STILL) return { cover: 0, edge: 0 };
  const past = distanceFromStructure - HOGWARTS_SKY_STILL;
  return {
    cover: Math.min(1, past / 8),
    edge: Math.min(1, past / 16),
  };
}

export async function createHogwartsScene(plate: HTMLImageElement): Promise<HogwartsScene | null> {
  const gate = await loadGate();
  if (!gate) return null;
  const pixels = imagePixels(plate);
  const cover = gate.cover.slice();
  const skyAmp = gate.skyAmp.slice();
  holdMoon(pixels, gate.sky, cover, skyAmp);
  const { base, detail } = cloudLayers(pixels, gate.sky, cover);

  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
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
  gl.viewport(0, 0, IMAGE_W, IMAGE_H);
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

  upload(gl, program, "uPlate", 0, raster(pixels));
  upload(gl, program, "uGate", 1, raster(packGate(gate.waterAmp, skyAmp, cover)));
  upload(gl, program, "uBase", 2, raster(base));
  upload(gl, program, "uDetail", 3, raster(detail));
  const timeLoc = gl.getUniformLocation(program, "uTime");
  if (!timeLoc) return null;
  gl.uniform1f(timeLoc, 0);
  return { canvas, gl, clock: 0, timeLoc };
}

export function drawHogwarts(pen: CanvasRenderingContext2D, scene: HogwartsScene, dt: number) {
  scene.clock += dt;
  scene.gl.uniform1f(scene.timeLoc, scene.clock);
  scene.gl.clear(scene.gl.COLOR_BUFFER_BIT);
  scene.gl.drawArrays(scene.gl.TRIANGLE_STRIP, 0, 4);
  pen.drawImage(scene.canvas, 0, 0, IMAGE_W, IMAGE_H);
}

export function releaseHogwarts(scene: HogwartsScene | null) {
  scene?.gl.getExtension("WEBGL_lose_context")?.loseContext();
}

function loadGate() {
  if (!gateTask) gateTask = buildGate();
  return gateTask;
}

async function buildGate(): Promise<GateField | null> {
  const image = new Image();
  image.src = DAY_PLATE;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const pixels = imagePixels(image);
  const skyAllowed = new Uint8Array(IMAGE_W * IMAGE_H);
  const waterAllowed = new Uint8Array(IMAGE_W * IMAGE_H);
  const skySeeds: number[] = [];
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      const offset = index * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (hogwartsDaySky(red, green, blue, y)) {
        skyAllowed[index] = 1;
        if (y === 0) skySeeds.push(index);
      }
      if (hogwartsDayWater(red, green, blue, y)) waterAllowed[index] = 1;
    }
  }
  const sky = flood(skyAllowed, skySeeds);
  const waterSeeds = [200, 160, 400, 600, 700, 900, 1100]
    .map((x) => ({ x, y: x < 500 ? 340 : 410 }))
    .filter((point) => waterAllowed[point.y * IMAGE_W + point.x])
    .map((point) => point.y * IMAGE_W + point.x);
  const water = flood(waterAllowed, waterSeeds);
  fillHoles(water);
  for (let index = 0; index < sky.length; index += 1) {
    if (!sky[index] || !water[index]) continue;
    const y = Math.floor(index / IMAGE_W);
    if (y > 310) sky[index] = 0;
    else water[index] = 0;
  }
  const skyDist = chamfer(sky);
  const waterDist = chamfer(water);
  const waterAmp = new Uint8Array(IMAGE_W * IMAGE_H);
  const skyAmp = new Uint8Array(IMAGE_W * IMAGE_H);
  const cover = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = 0; y < IMAGE_H; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      if (water[index] && waterDist[index] > 2) {
        const shore = Math.min(1, (waterDist[index] - 2) / 18);
        const nearer = 0.62 + 0.38 * Math.min(1, Math.max(0, (y - 320) / 150));
        waterAmp[index] = Math.round(shore * nearer * 255);
        cover[index] = Math.round(Math.min(1, waterDist[index] / 6) * 255);
      } else if (sky[index]) {
        const motion = hogwartsSkyMotion(skyDist[index]);
        if (motion.cover <= 0) continue;
        const depth = Math.min(1, Math.max(0, (y - 8) / 250));
        skyAmp[index] = Math.round(motion.edge * (0.18 + 0.82 * depth) * 255);
        cover[index] = Math.round(motion.cover * 255);
      }
    }
  }
  return { sky, waterAmp, skyAmp, cover };
}

function holdMoon(pixels: Uint8ClampedArray, sky: Uint8Array, cover: Uint8Array, skyAmp: Uint8Array) {
  let sum = 0;
  let count = 0;
  let bright = 0;
  let sumX = 0;
  let sumY = 0;
  let minX = IMAGE_W;
  let maxX = 0;
  let minY = IMAGE_H;
  let maxY = 0;
  for (let y = 0; y < 190; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      if (!sky[index]) continue;
      const offset = index * 4;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      sum += lum;
      count += 1;
      if (lum < 215) continue;
      bright += 1;
      sumX += x;
      sumY += y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (count < 1000 || sum / count > 90 || bright < 40 || bright > 2500) return;
  const width = maxX - minX;
  const height = maxY - minY;
  if (width > 90 || height > 90 || width < 8 || height < 8) return;
  const cx = sumX / bright;
  const cy = sumY / bright;
  const radius = Math.max(width, height) * 0.62 + 10;
  const outer = radius + 16;
  const y0 = Math.max(0, Math.floor(cy - outer));
  const y1 = Math.min(IMAGE_H - 1, Math.ceil(cy + outer));
  const x0 = Math.max(0, Math.floor(cx - outer));
  const x1 = Math.min(IMAGE_W - 1, Math.ceil(cx + outer));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > outer) continue;
      const keep = dist <= radius ? 0 : (dist - radius) / (outer - radius);
      const index = y * IMAGE_W + x;
      cover[index] = Math.round(cover[index] * keep);
      skyAmp[index] = Math.round(skyAmp[index] * keep);
    }
  }
}

function cloudLayers(pixels: Uint8ClampedArray, sky: Uint8Array, cover: Uint8Array) {
  const mask = new Uint8Array(sky.length);
  const skyDist = chamfer(sky);
  for (let index = 0; index < sky.length; index += 1) mask[index] = cover[index] > 8 && sky[index] ? 1 : 0;
  const base = blurMasked(pixels, mask, 54);
  const detail = new Uint8ClampedArray(pixels.length);
  for (let index = 0; index < sky.length; index += 1) {
    const offset = index * 4;
    if (skyDist[index] < 22 && mask[index]) {
      base[offset] = pixels[offset];
      base[offset + 1] = pixels[offset + 1];
      base[offset + 2] = pixels[offset + 2];
      base[offset + 3] = 255;
      detail[offset] = 128;
      detail[offset + 1] = 128;
      detail[offset + 2] = 128;
      detail[offset + 3] = 255;
      continue;
    }
    if (!mask[index]) {
      detail[offset] = 128;
      detail[offset + 1] = 128;
      detail[offset + 2] = 128;
      detail[offset + 3] = 255;
      base[offset + 3] = 255;
      continue;
    }
    const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
    const around = neighborLum(pixels, index);
    const star = lum > around + 18 && lum > 36 && lum < 150;
    for (let channel = 0; channel < 3; channel += 1) {
      if (star) {
        base[offset + channel] = pixels[offset + channel];
        detail[offset + channel] = 128;
      } else {
        const delta = pixels[offset + channel] - base[offset + channel];
        detail[offset + channel] = Math.max(0, Math.min(255, Math.round(delta + 128)));
      }
    }
    base[offset + 3] = 255;
    detail[offset + 3] = 255;
  }
  return { base, detail };
}

function neighborLum(pixels: Uint8ClampedArray, index: number) {
  const x = index % IMAGE_W;
  const y = Math.floor(index / IMAGE_W);
  let sum = 0;
  let count = 0;
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) {
    const xx = x + dx;
    const yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= IMAGE_W || yy >= IMAGE_H) continue;
    const offset = (yy * IMAGE_W + xx) * 4;
    sum += (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
    count += 1;
  }
  return count ? sum / count : 0;
}

function blurMasked(pixels: Uint8ClampedArray, mask: Uint8Array, radius: number) {
  const width = IMAGE_W + 1;
  const height = IMAGE_H + 1;
  const integralR = new Float64Array(width * height);
  const integralG = new Float64Array(width * height);
  const integralB = new Float64Array(width * height);
  const integralW = new Float64Array(width * height);
  for (let y = 0; y < IMAGE_H; y += 1) {
    let runR = 0;
    let runG = 0;
    let runB = 0;
    let runW = 0;
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      const on = mask[index];
      const offset = index * 4;
      runR += on ? pixels[offset] : 0;
      runG += on ? pixels[offset + 1] : 0;
      runB += on ? pixels[offset + 2] : 0;
      runW += on;
      const cell = (y + 1) * width + (x + 1);
      const above = y * width + (x + 1);
      integralR[cell] = integralR[above] + runR;
      integralG[cell] = integralG[above] + runG;
      integralB[cell] = integralB[above] + runB;
      integralW[cell] = integralW[above] + runW;
    }
  }
  const out = new Uint8ClampedArray(pixels.length);
  for (let y = 0; y < IMAGE_H; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(IMAGE_H, y + radius + 1);
    for (let x = 0; x < IMAGE_W; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(IMAGE_W, x + radius + 1);
      const weight = rect(integralW, x0, y0, x1, y1, width);
      const offset = (y * IMAGE_W + x) * 4;
      if (weight < 1) {
        out[offset] = pixels[offset];
        out[offset + 1] = pixels[offset + 1];
        out[offset + 2] = pixels[offset + 2];
        continue;
      }
      out[offset] = Math.round(rect(integralR, x0, y0, x1, y1, width) / weight);
      out[offset + 1] = Math.round(rect(integralG, x0, y0, x1, y1, width) / weight);
      out[offset + 2] = Math.round(rect(integralB, x0, y0, x1, y1, width) / weight);
    }
  }
  return out;
}

function rect(integral: Float64Array, x0: number, y0: number, x1: number, y1: number, width: number) {
  const stride = width;
  return integral[y1 * stride + x1] - integral[y0 * stride + x1] - integral[y1 * stride + x0] + integral[y0 * stride + x0];
}

function packGate(waterAmp: Uint8Array, skyAmp: Uint8Array, cover: Uint8Array) {
  const packed = new Uint8ClampedArray(IMAGE_W * IMAGE_H * 4);
  for (let index = 0; index < waterAmp.length; index += 1) {
    const offset = index * 4;
    packed[offset] = waterAmp[index];
    packed[offset + 1] = skyAmp[index];
    packed[offset + 2] = cover[index];
    packed[offset + 3] = 255;
  }
  return packed;
}

function raster(pixels: Uint8ClampedArray) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const copy = new Uint8ClampedArray(IMAGE_W * IMAGE_H * 4);
  copy.set(pixels);
  pen.putImageData(new ImageData(copy, IMAGE_W, IMAGE_H), 0, 0);
  return canvas;
}

function imagePixels(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return new Uint8ClampedArray(IMAGE_W * IMAGE_H * 4);
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  return pen.getImageData(0, 0, IMAGE_W, IMAGE_H).data;
}

function flood(allowed: Uint8Array, seeds: number[]) {
  const out = new Uint8Array(IMAGE_W * IMAGE_H);
  const queue = new Int32Array(IMAGE_W * IMAGE_H);
  let head = 0;
  let tail = 0;
  for (const seed of seeds) {
    if (!allowed[seed] || out[seed]) continue;
    out[seed] = 1;
    queue[tail] = seed;
    tail += 1;
  }
  while (head < tail) {
    const index = queue[head];
    head += 1;
    const x = index % IMAGE_W;
    if (x > 0 && allowed[index - 1] && !out[index - 1]) {
      out[index - 1] = 1;
      queue[tail] = index - 1;
      tail += 1;
    }
    if (x + 1 < IMAGE_W && allowed[index + 1] && !out[index + 1]) {
      out[index + 1] = 1;
      queue[tail] = index + 1;
      tail += 1;
    }
    if (index >= IMAGE_W && allowed[index - IMAGE_W] && !out[index - IMAGE_W]) {
      out[index - IMAGE_W] = 1;
      queue[tail] = index - IMAGE_W;
      tail += 1;
    }
    if (index + IMAGE_W < out.length && allowed[index + IMAGE_W] && !out[index + IMAGE_W]) {
      out[index + IMAGE_W] = 1;
      queue[tail] = index + IMAGE_W;
      tail += 1;
    }
  }
  return out;
}

function fillHoles(mask: Uint8Array) {
  const seen = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  let head = 0;
  let tail = 0;
  const push = (index: number) => {
    if (mask[index] || seen[index]) return;
    seen[index] = 1;
    queue[tail] = index;
    tail += 1;
  };
  for (let x = 0; x < IMAGE_W; x += 1) {
    push(x);
    push((IMAGE_H - 1) * IMAGE_W + x);
  }
  for (let y = 0; y < IMAGE_H; y += 1) {
    push(y * IMAGE_W);
    push(y * IMAGE_W + IMAGE_W - 1);
  }
  while (head < tail) {
    const index = queue[head];
    head += 1;
    const x = index % IMAGE_W;
    if (x > 0) push(index - 1);
    if (x + 1 < IMAGE_W) push(index + 1);
    if (index >= IMAGE_W) push(index - IMAGE_W);
    if (index + IMAGE_W < mask.length) push(index + IMAGE_W);
  }
  for (let index = 0; index < mask.length; index += 1) {
    if (!mask[index] && !seen[index]) mask[index] = 1;
  }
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
