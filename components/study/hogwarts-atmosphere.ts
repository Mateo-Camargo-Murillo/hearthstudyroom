const IMAGE_W = 1280;
const IMAGE_H = 720;
const RENDER_W = 1920;
const RENDER_H = 1080;
const DAY_PLATE = "/rooms/hogwarts-study-day.jpg";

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
uniform float uTime;
uniform vec3 uCloudHi;
uniform vec3 uCloudLo;
uniform float uCloudGain;
uniform float uNight;
uniform sampler2D uClouds;
varying vec2 vUv;

vec4 cloudStrip(vec2 uv) {
  float inside = step(0.0, uv.y) * step(uv.y, 1.0);
  return texture2D(uClouds, uv) * inside;
}

void main() {
  vec4 gate = texture2D(uGate, vUv);
  float waterAmp = gate.r;
  float skyAmp = gate.g;
  float cover = gate.b;
  if (waterAmp < 0.004 && skyAmp < 0.004) {
    gl_FragColor = vec4(0.0);
    return;
  }
  float x = vUv.x * 1280.0;
  float y = (1.0 - vUv.y) * 720.0;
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
    gl_FragColor = vec4(texture2D(uPlate, sampleUv).rgb, cover);
    return;
  }

  // Two banks of the same painted strip. The nearer one crosses the
  // sky a little faster, so the layers slip past each other in the wind.
  float wind = uTime * 0.011;
  vec2 farUv = vec2(vUv.x * 0.92 + 0.15 - wind * 0.42, (vUv.y - 0.50) / 0.78);
  vec2 nearUv = vec2(vUv.x * 1.28 + 0.48 - wind, (vUv.y - 0.36) / 0.95);
  vec4 far = cloudStrip(farUv);
  vec4 near = cloudStrip(nearUv);
  float farAlpha = far.a * 0.62;
  float nearAlpha = near.a;
  vec3 farColor = mix(uCloudLo, uCloudHi, far.r);
  vec3 nearColor = mix(uCloudLo, uCloudHi, near.r);
  float coverCloud = farAlpha + nearAlpha * (1.0 - farAlpha);
  vec3 cloud = coverCloud > 0.001
    ? (farColor * farAlpha + nearColor * nearAlpha * (1.0 - farAlpha)) / coverCloud
    : uCloudHi;
  // The cloud body is solid, so the photograph cannot show through it.
  // A half-transparent cloud was tracing every tower. The castle stays the photo.
  if (uNight > 0.5) {
    vec3 plate = texture2D(uPlate, vUv).rgb;
    float star = smoothstep(0.62, 0.95, dot(plate, vec3(0.3, 0.55, 0.15)));
    float body = clamp(coverCloud, 0.0, 1.0) * (1.0 - star);
    gl_FragColor = vec4(cloud, body * skyAmp);
    return;
  }
  coverCloud *= uCloudGain * skyAmp;
  gl_FragColor = vec4(cloud, coverCloud);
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

const CLOUD_STRIP = "/rooms/hogwarts-clouds.png";

let gateTask: Promise<GateField | null> | null = null;
let cloudTask: Promise<HTMLImageElement | null> | null = null;

export function hogwartsDaySky(red: number, green: number, blue: number, y: number) {
  if (y > 450) return false;
  const lum = (red + green + blue) / 3;
  const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
  if (blue > red + 24 && blue > green + 10 && blue > 150) return true;
  if (lum > 188 && chroma < 42 && y < 230 && blue > 140) return true;
  return false;
}

export function hogwartsDayWater(red: number, green: number, blue: number, y: number) {
  if (y < 520) return false;
  if (green > red + 12 && green > blue) return false;
  if (red > blue + 6 && red > green) return false;
  const lum = (red + green + blue) / 3;
  if (lum > 170) return false;
  // Bright bay beside the picnic bench. The cliff above it is not this blue.
  if (y >= 568 && y < 650 && blue > red + 18 && blue > 130 && blue > green && red < 160) return true;
  // Dark inlet under the boathouse. Shaded rock fails the blue test.
  if (y < 640 || lum > 150 || blue < 50 || blue < red + 4 || blue + 6 < green || red >= 110) return false;
  return true;
}

export type HogwartsLight = "day" | "sunset" | "night";

const CLOUD_TONES: Record<HogwartsLight, {
  hi: [number, number, number];
  lo: [number, number, number];
  gain: number;
  night: number;
}> = {
  day: { hi: [1, 1, 1], lo: [0.73, 0.78, 0.86], gain: 0.92, night: 0 },
  sunset: { hi: [1, 0.89, 0.73], lo: [0.58, 0.28, 0.25], gain: 1, night: 0 },
  night: { hi: [0.18, 0.28, 0.46], lo: [0.06, 0.14, 0.28], gain: 0.4, night: 1 },
};

/** Near-black roofs, slate, and lit windows. Night sky stays bluer than the masonry. */
export function hogwartsNightBuilding(red: number, green: number, blue: number) {
  if (red > blue + 20 && red > 45) return true;
  const lum = (red + green + blue) / 3;
  if (blue < 30 && green < 18 && lum < 24) return true;
  if (lum > 16 && lum < 110 && Math.abs(blue - red) < 14 && Math.abs(green - red) < 14 && red > 14) return true;
  return false;
}

/** Open night sky. Dark roofs stay out: they are only a little bluer than black. */
export function hogwartsNightSky(red: number, green: number, blue: number) {
  const lum = (red + green + blue) / 3;
  if (lum > 180 && Math.abs(red - blue) < 35 && Math.abs(red - green) < 35) return true;
  if (blue < 32 || lum < 15 || lum > 155) return false;
  return blue > red + 26 && blue + 4 >= green;
}

export function hogwartsPlateLight(meanLum: number, meanRed: number, meanBlue: number): HogwartsLight {
  if (meanLum < 80) return "night";
  if (meanRed > meanBlue + 8) return "sunset";
  return "day";
}

/** White day clouds, warm sunset clouds, and the lighter night wisps. Clear sky, stars, and the sun stay out. */
export function hogwartsCloudPixel(red: number, green: number, blue: number, light: HogwartsLight) {
  const lum = (red + green + blue) / 3;
  const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
  if (light === "night") return lum > 40 && lum < 125 && blue > 58 && blue > red + 20 && blue > green + 4;
  if (light === "day") return lum > 186 && chroma < 48 && blue > 145 && blue <= red + 36;
  if (red > blue + 60 && lum > 140) return false;
  return lum > 125 && lum < 205 && chroma >= 22 && chroma <= 62 && red > blue + 4 && red < blue + 58;
}

/** The bright core of the sunset sun. */
export function hogwartsSunPixel(red: number, green: number, blue: number) {
  const lum = (red + green + blue) / 3;
  return red > blue + 100 && lum > 185;
}

export async function createHogwartsScene(plate: HTMLImageElement): Promise<HogwartsScene | null> {
  const [gate, clouds] = await Promise.all([loadGate(), loadCloudStrip()]);
  if (!gate || !clouds) return null;
  const pixels = imagePixels(plate);
  const cover = gate.cover.slice();
  const skyAmp = gate.skyAmp.slice();
  const waterAmp = gate.waterAmp.slice();
  const light = readLight(pixels, gate.sky);
  if (light === "night") paintNightSky(pixels, waterAmp, skyAmp);
  else paintSky(gate.sky, waterAmp, skyAmp);
  holdMoon(pixels, gate.sky, cover, skyAmp);
  settleFurniture(pixels, waterAmp, cover);
  const tone = CLOUD_TONES[light];

  const canvas = document.createElement("canvas");
  canvas.width = RENDER_W;
  canvas.height = RENDER_H;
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
  gl.viewport(0, 0, RENDER_W, RENDER_H);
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

  upload(gl, program, "uPlate", 0, plateRaster(plate), gl.CLAMP_TO_EDGE);
  upload(gl, program, "uGate", 1, raster(packGate(waterAmp, skyAmp, cover)), gl.CLAMP_TO_EDGE);
  upload(gl, program, "uClouds", 2, clouds, gl.REPEAT);
  const timeLoc = gl.getUniformLocation(program, "uTime");
  const hiLoc = gl.getUniformLocation(program, "uCloudHi");
  const loLoc = gl.getUniformLocation(program, "uCloudLo");
  const gainLoc = gl.getUniformLocation(program, "uCloudGain");
  const nightLoc = gl.getUniformLocation(program, "uNight");
  if (!timeLoc || !hiLoc || !loLoc || !gainLoc || !nightLoc) return null;
  gl.uniform1f(timeLoc, 0);
  gl.uniform3f(hiLoc, tone.hi[0], tone.hi[1], tone.hi[2]);
  gl.uniform3f(loLoc, tone.lo[0], tone.lo[1], tone.lo[2]);
  gl.uniform1f(gainLoc, tone.gain);
  gl.uniform1f(nightLoc, tone.night);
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

function loadCloudStrip() {
  if (!cloudTask) {
    const image = new Image();
    image.src = CLOUD_STRIP;
    cloudTask = image.decode().then(() => image).catch(() => null);
  }
  return cloudTask;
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
  const waterSeeds: number[] = [];
  for (const y of [600, 690, 710]) {
    for (let x = 16; x < IMAGE_W; x += 32) {
      const index = y * IMAGE_W + x;
      if (waterAllowed[index]) waterSeeds.push(index);
    }
  }
  const water = flood(waterAllowed, waterSeeds);
  fillHoles(water);
  for (let index = 0; index < sky.length; index += 1) {
    if (!sky[index] || !water[index]) continue;
    const y = Math.floor(index / IMAGE_W);
    if (y > 310) sky[index] = 0;
    else water[index] = 0;
  }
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
      }
    }
  }
  return { sky, waterAmp, skyAmp, cover };
}

/** The picnic table and notebook sit in front of the lake, so they stay still. */
function settleFurniture(pixels: Uint8ClampedArray, waterAmp: Uint8Array, cover: Uint8Array) {
  for (let index = 0; index < waterAmp.length; index += 1) {
    if (!waterAmp[index]) continue;
    const offset = index * 4;
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    if (red > blue + 6 || (green > blue + 8 && green > red)) {
      waterAmp[index] = 0;
      cover[index] = 0;
    }
  }
}

/** Open sky, held back a few pixels from the stone so a cloud bank ends at the tower instead of outlining it. */
function paintSky(sky: Uint8Array, waterAmp: Uint8Array, skyAmp: Uint8Array) {
  const skyDist = chamfer(sky);
  for (let index = 0; index < sky.length; index += 1) {
    skyAmp[index] = 0;
    if (!sky[index] || waterAmp[index]) continue;
    skyAmp[index] = skyDist[index] > 3 ? 255 : 0;
  }
}

/**
 * Night clouds stop on the night stone. The matte is only on or off:
 * a wide fade around the towers was a second, transparent castle.
 * The day roofline does not match this plate, so it is not reused.
 * Dark patches inside the clouds are not the castle, so they stay sky.
 */
function paintNightSky(pixels: Uint8ClampedArray, waterAmp: Uint8Array, skyAmp: Uint8Array) {
  const band = 500;
  const solid = new Uint8Array(IMAGE_W * IMAGE_H);
  const window = new Uint8Array(IMAGE_W * IMAGE_H);
  for (let y = 0; y < band; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      if (waterAmp[index]) continue;
      const offset = index * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (hogwartsNightSky(red, green, blue)) continue;
      solid[index] = 1;
      if (red > blue + 20 && red > 80) window[index] = 1;
    }
  }
  const seen = new Uint8Array(solid.length);
  const occluder = new Uint8Array(solid.length);
  const queue = new Int32Array(solid.length);
  const members: number[] = [];
  for (let start = 0; start < solid.length; start += 1) {
    if (!solid[start] || seen[start]) continue;
    let head = 0;
    let tail = 0;
    let touchesLand = false;
    let hasWindow = false;
    queue[tail] = start;
    tail += 1;
    seen[start] = 1;
    members.length = 0;
    while (head < tail) {
      const index = queue[head];
      head += 1;
      members.push(index);
      const x = index % IMAGE_W;
      if (Math.floor(index / IMAGE_W) >= band - 12) touchesLand = true;
      if (window[index]) hasWindow = true;
      const push = (next: number) => {
        if (!solid[next] || seen[next]) return;
        seen[next] = 1;
        queue[tail] = next;
        tail += 1;
      };
      if (x > 0) push(index - 1);
      if (x + 1 < IMAGE_W) push(index + 1);
      if (index >= IMAGE_W) push(index - IMAGE_W);
      if (index + IMAGE_W < solid.length) push(index + IMAGE_W);
    }
    if (!hasWindow && !touchesLand) continue;
    for (const index of members) occluder[index] = 1;
  }
  const allowed = new Uint8Array(solid.length);
  const seeds: number[] = [];
  for (let y = 0; y < band; y += 1) {
    for (let x = 0; x < IMAGE_W; x += 1) {
      const index = y * IMAGE_W + x;
      if (occluder[index] || waterAmp[index]) continue;
      allowed[index] = 1;
      if (y === 0) seeds.push(index);
    }
  }
  const sky = flood(allowed, seeds);
  const skyDist = chamfer(sky);
  for (let index = 0; index < sky.length; index += 1) {
    skyAmp[index] = sky[index] && !waterAmp[index] && skyDist[index] > 4 ? 255 : 0;
  }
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

function readLight(pixels: Uint8ClampedArray, sky: Uint8Array): HogwartsLight {
  let lum = 0;
  let red = 0;
  let blue = 0;
  let count = 0;
  for (let y = 0; y < 160; y += 3) {
    for (let x = 0; x < IMAGE_W; x += 3) {
      const index = y * IMAGE_W + x;
      if (!sky[index]) continue;
      const offset = index * 4;
      red += pixels[offset];
      blue += pixels[offset + 2];
      lum += (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      count += 1;
    }
  }
  if (count < 100) return "day";
  return hogwartsPlateLight(lum / count, red / count, blue / count);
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

function plateRaster(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const width = Math.max(IMAGE_W, image.naturalWidth || IMAGE_W);
  const height = Math.max(IMAGE_H, image.naturalHeight || IMAGE_H);
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  pen.drawImage(image, 0, 0, width, height);
  return canvas;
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

function upload(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  name: string,
  unit: number,
  source: HTMLCanvasElement | HTMLImageElement,
  wrapS: number,
) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  const location = gl.getUniformLocation(program, name);
  if (location) gl.uniform1i(location, unit);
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
