const IMAGE_W = 1280;
const IMAGE_H = 720;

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
  bool sea = waterAmp >= skyAmp;
  vec2 offset = vec2(0.0);
  float swell = 0.0;
  float slope = 0.0;
  float nearness = 0.0;
  if (sea) {
    // Far water stays almost still. Foreground swell grows toward the glass.
    nearness = clamp((y - 286.0) / 168.0, 0.0, 1.0);
    nearness = nearness * nearness * (3.0 - 2.0 * nearness);
    float pace = 0.86 + 0.14 * sin(uTime * 0.071 + x * 0.0015);
    float t = uTime * pace;
    float longWave = sin(x * 0.0105 + y * 0.0042 - t * 0.38 + sin(t * 0.053) * 0.35);
    float crossWave = sin(x * 0.0185 - y * 0.009 - t * 0.27 + 1.4);
    float shortWave = sin(x * 0.033 + y * 0.017 - t * 0.51 + 2.2);
    float driftWave = sin(x * 0.0068 + t * 0.16 + sin(y * 0.008 + t * 0.041));
    swell = longWave * 0.56 + crossWave * 0.27 + shortWave * 0.12 + driftWave * 0.18;
    slope = cos(x * 0.0105 + y * 0.0042 - t * 0.38) * 0.56
      + cos(x * 0.0185 - y * 0.009 - t * 0.27 + 1.4) * 0.27
      + cos(x * 0.033 + y * 0.017 - t * 0.51 + 2.2) * 0.12;
    float amp = waterAmp * (2.8 + nearness * 6.6);
    offset.x = (swell * 0.42 + crossWave * 0.16) * amp;
    offset.y = (swell * 0.78 + shortWave * 0.08) * amp;
  } else {
    float drift = (sin(uTime * 0.145) * 0.64 + sin(uTime * 0.037 + 1.35) * 0.36) * 42.0 * skyAmp;
    offset.x = drift;
    offset.y = sin(uTime * 0.06 + x * 0.005) * 1.35 * skyAmp;
  }
  float sx = clamp(x - offset.x, 0.0, 1279.0);
  float sy = clamp(y - offset.y, 0.0, 719.0);
  vec2 sampleUv = vec2(sx / 1280.0, 1.0 - sy / 720.0);
  vec4 sampleGate = texture2D(uGate, sampleUv);
  float source = sea ? sampleGate.r : sampleGate.g;
  if (source < 0.045) sampleUv = vUv;
  vec4 color = texture2D(uPlate, sampleUv);
  if (sea) {
    float ridge = smoothstep(0.22, 0.86, swell);
    float trough = smoothstep(-0.08, -0.62, swell);
    float facing = smoothstep(0.05, 0.72, slope);
    float shimmer = facing * ridge * (0.55 + 0.45 * sin(x * 0.11 + y * 0.05 - uTime * 0.74));
    float bright = max(color.r, max(color.g, color.b));
    float lit = smoothstep(0.16, 0.82, bright);
    color.rgb *= 1.0 + ridge * (0.055 + nearness * 0.07) * waterAmp;
    color.rgb += vec3(0.04, 0.052, 0.058) * ridge * waterAmp * (0.5 + nearness * 0.5);
    color.rgb += vec3(0.085, 0.09, 0.082) * shimmer * lit * waterAmp * (0.32 + nearness * 0.5);
    color.rgb *= 1.0 - trough * (0.035 + nearness * 0.03) * waterAmp;
  }
  gl_FragColor = vec4(color.rgb, cover);
}
`;

export type OceanScene = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  clock: number;
  timeLoc: WebGLUniformLocation;
};

export function createOceanScene(image: HTMLImageElement): OceanScene | null {
  const plate = document.createElement("canvas");
  plate.width = IMAGE_W;
  plate.height = IMAGE_H;
  const pen = plate.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, IMAGE_W, IMAGE_H);
  const frame = pen.getImageData(0, 0, IMAGE_W, IMAGE_H);
  const gate = buildGate(frame.data);
  pen.putImageData(frame, 0, 0);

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

  upload(gl, program, "uPlate", 0, plate);
  const gateCanvas = document.createElement("canvas");
  gateCanvas.width = IMAGE_W;
  gateCanvas.height = IMAGE_H;
  const gatePen = gateCanvas.getContext("2d");
  if (!gatePen) return null;
  gatePen.putImageData(new ImageData(gate, IMAGE_W, IMAGE_H), 0, 0);
  upload(gl, program, "uGate", 1, gateCanvas);

  const timeLoc = gl.getUniformLocation(program, "uTime");
  if (!timeLoc) return null;
  gl.uniform1f(timeLoc, 0);
  return { canvas, gl, clock: 0, timeLoc };
}

export function drawOcean(pen: CanvasRenderingContext2D, scene: OceanScene, dt: number) {
  scene.clock += dt;
  const { gl } = scene;
  gl.uniform1f(scene.timeLoc, scene.clock);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  pen.save();
  pen.beginPath();
  pen.moveTo(MAIN_GLASS[0][0], MAIN_GLASS[0][1]);
  for (let i = 1; i < MAIN_GLASS.length; i += 1) pen.lineTo(MAIN_GLASS[i][0], MAIN_GLASS[i][1]);
  pen.closePath();
  pen.rect(554, 52, 72, 356);
  pen.clip();
  pen.drawImage(scene.canvas, 0, 0, IMAGE_W, IMAGE_H);
  pen.restore();
}

export function releaseOcean(scene: OceanScene | null) {
  scene?.gl.getExtension("WEBGL_lose_context")?.loseContext();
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
      } else if (y > horizon + 5 && blue > red + 8 && blue > 42 && green > 30 && green < blue + 48) {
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
