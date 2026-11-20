import sharp from "sharp";

const W = 1024;
const H = 512;
const GRAD = Array.from({ length: 256 }, (_, i) => {
  const angle = (i / 256) * Math.PI * 2;
  return [Math.cos(angle), Math.sin(angle)];
});

function hash(ix, iy) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function perlin(x, y, period) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fade(fx);
  const uy = fade(fy);
  const wrap = (i) => ((i % period) + period) % period;
  const dot = (ix, iy, dx, dy) => {
    const g = GRAD[Math.floor(hash(wrap(ix), iy) * 256) & 255];
    return g[0] * dx + g[1] * dy;
  };
  const n00 = dot(x0, y0, fx, fy);
  const n10 = dot(x0 + 1, y0, fx - 1, fy);
  const n01 = dot(x0, y0 + 1, fx, fy - 1);
  const n11 = dot(x0 + 1, y0 + 1, fx - 1, fy - 1);
  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

// u is 0..1 across the tile. Every octave completes an integer number of
// periods, so the strip can scroll without a seam. v is not tiled.
function fbm(u, v, cells) {
  let value = 0;
  let weight = 0.5;
  let span = cells;
  for (let octave = 0; octave < 6; octave += 1) {
    value += weight * perlin(u * span, v * span, span);
    span *= 2;
    weight *= 0.5;
  }
  return value;
}

function smooth(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const field = new Float32Array(W * H);
const detailField = new Float32Array(W * H);
for (let y = 0; y < H; y += 1) {
  const v = y / H;
  for (let x = 0; x < W; x += 1) {
    const u = x / W;
    const warpX = fbm(u, v * 0.55 + 0.2, 3);
    const warpY = fbm(u + 0.37, v * 0.55 + 1.4, 3);
    const uu = u + warpX * 0.09;
    const vv = v + warpY * 0.05;
    const base = fbm(uu, vv * 0.7 + 0.15, 4);
    const detail = fbm(uu + 0.2, vv * 1.3 + 2.2, 8);
    const floor = 0.22 + fbm(u + 0.15, 0.4, 2) * 0.07;
    const ceil = 0.84 + fbm(u + 0.55, 1.8, 2) * 0.06;
    const column = smooth(floor, floor + 0.14, v) * smooth(ceil, ceil - 0.3, v);
    const index = y * W + x;
    field[index] = (base * 0.72 + detail * 0.28 + 0.2) * column;
    detailField[index] = detail;
  }
}

const sample = [];
for (let index = 0; index < field.length; index += 13) sample.push(field[index]);
sample.sort((a, b) => a - b);
const at = (p) => sample[Math.min(sample.length - 1, Math.floor(sample.length * p))];
const low = at(0.58);
const high = Math.max(at(0.8), low + 0.05);

const rgba = Buffer.alloc(W * H * 4);
for (let index = 0; index < field.length; index += 1) {
  let density = smooth(0.1, 0.82, smooth(low, high, field[index]));
  const fringe = density * (1 - density) * 4;
  density = Math.min(1, Math.max(0, density + detailField[index] * 0.12 * fringe));
  const y = Math.floor(index / W);
  const above = y >= 18 ? field[index - 18 * W] : field[index];
  const below = y + 18 < H ? field[index + 18 * W] : field[index];
  const belly = smooth(low, high, above) - smooth(low, high, below);
  const light = Math.min(1, Math.max(0.34, 0.62 - belly * 0.4));
  const o = index * 4;
  const shade = Math.round(light * 255);
  rgba[o] = shade;
  rgba[o + 1] = shade;
  rgba[o + 2] = shade;
  rgba[o + 3] = Math.round(density * 255);
}

await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile("public/rooms/hogwarts-clouds.png");
console.log("wrote public/rooms/hogwarts-clouds.png");
