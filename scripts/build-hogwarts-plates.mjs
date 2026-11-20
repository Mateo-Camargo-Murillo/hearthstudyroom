import fs from "fs";
import path from "path";
import sharp from "sharp";

const W = 1280;
const H = 720;
const OUT_W = 2560;
const OUT_H = 1440;
const root = path.join(process.cwd(), "public", "rooms");
const cache = "/tmp/hogwarts-src";

async function source(name) {
  fs.mkdirSync(cache, { recursive: true });
  const cached = path.join(cache, name);
  const live = path.join(root, name);
  if (!fs.existsSync(cached)) fs.copyFileSync(live, cached);
  const { data, info } = await sharp(cached).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}

function daySky(red, green, blue, y) {
  if (y > 450) return false;
  const lum = (red + green + blue) / 3;
  const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
  if (blue > red + 24 && blue > green + 10 && blue > 150) return true;
  if (lum > 188 && chroma < 42 && y < 230 && blue > 140) return true;
  return false;
}

function floodSky(pixels) {
  const allowed = new Uint8Array(W * H);
  const seeds = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const index = y * W + x;
      const offset = index * 3;
      if (!daySky(pixels[offset], pixels[offset + 1], pixels[offset + 2], y)) continue;
      allowed[index] = 1;
      if (y === 0) seeds.push(index);
    }
  }
  const out = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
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
    const x = index % W;
    if (x > 0 && allowed[index - 1] && !out[index - 1]) {
      out[index - 1] = 1;
      queue[tail] = index - 1;
      tail += 1;
    }
    if (x + 1 < W && allowed[index + 1] && !out[index + 1]) {
      out[index + 1] = 1;
      queue[tail] = index + 1;
      tail += 1;
    }
    if (index >= W && allowed[index - W] && !out[index - W]) {
      out[index - W] = 1;
      queue[tail] = index - W;
      tail += 1;
    }
    if (index + W < out.length && allowed[index + W] && !out[index + W]) {
      out[index + W] = 1;
      queue[tail] = index + W;
      tail += 1;
    }
  }
  return out;
}

function absorbClouds(pixels, sky) {
  let edge = sky.slice();
  for (let pass = 0; pass < 140; pass += 1) {
    const next = edge.slice();
    let grew = false;
    for (let y = 1; y < H - 1 && y <= 470; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const index = y * W + x;
        if (edge[index]) continue;
        if (!(edge[index - 1] || edge[index + 1] || edge[index - W] || edge[index + W])) continue;
        const offset = index * 3;
        const red = pixels[offset];
        const green = pixels[offset + 1];
        const blue = pixels[offset + 2];
        const lum = (red + green + blue) / 3;
        const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
        const paleSky = lum > 165 && chroma < 50 && blue + 4 >= red && blue + 4 >= green;
        const brightCloud = lum > 200 && chroma < 42 && red < blue + 30 && green + 15 > blue;
        if (paleSky || brightCloud) {
          next[index] = 1;
          grew = true;
        }
      }
    }
    edge = next;
    if (!grew) break;
  }
  return edge;
}

function clearSkyRows(pixels, sky) {
  const samples = [];
  for (let y = 0; y < 300; y += 1) {
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    for (let x = 0; x < W; x += 6) {
      const index = y * W + x;
      if (!sky[index]) continue;
      const offset = index * 3;
      const lum = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      const chroma = Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]) - Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
      if (lum > 205 || chroma < 14) continue;
      red += pixels[offset];
      green += pixels[offset + 1];
      blue += pixels[offset + 2];
      count += 1;
    }
    if (count > 8) samples.push({ y, color: [red / count, green / count, blue / count] });
  }
  const top = samples[0]?.color ?? [88, 148, 204];
  const low = samples[samples.length - 1]?.color ?? [146, 192, 226];
  const span = Math.max(1, (samples[samples.length - 1]?.y ?? 280) - (samples[0]?.y ?? 0));
  return Array.from({ length: H }, (_, y) => {
    const t = Math.min(1, Math.max(0, (y - (samples[0]?.y ?? 0)) / span));
    return lerp(top, low, t);
  });
}

function keepBrightWisps(pixels, sky) {
  const next = sky.slice();
  for (let y = 0; y < 400; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const index = y * W + x;
      if (next[index]) continue;
      const offset = index * 3;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const lum = (red + green + blue) / 3;
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      if (lum > 198 && chroma < 26 && blue + 8 > red) next[index] = 1;
    }
  }
  return next;
}

function paintRows(pixels, mask, rows) {
  const copy = Buffer.from(pixels);
  for (let index = 0; index < mask.length; index += 1) {
    if (!mask[index]) continue;
    const color = rows[Math.floor(index / W)];
    const offset = index * 3;
    const dither = (hash(index % W, Math.floor(index / W)) - 0.5) * 2.4;
    copy[offset] = clampByte(color[0] + dither);
    copy[offset + 1] = clampByte(color[1] + dither);
    copy[offset + 2] = clampByte(color[2] + dither);
  }
  return copy;
}

function hash(x, y) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise(x, y) {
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
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function isStone(red, green, blue) {
  const lum = (red + green + blue) / 3;
  const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
  if (lum < 42 || lum > 188) return false;
  if (chroma > 30) return false;
  if (green > red + 6 && green > blue) return false;
  if (blue > red + 16 && blue > 110) return false;
  return true;
}

function addStoneDetail(pixels, width, height) {
  const copy = Buffer.from(pixels);
  const horizon = Math.round(height * 0.78);
  for (let y = 0; y < horizon; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      const red = copy[offset];
      const green = copy[offset + 1];
      const blue = copy[offset + 2];
      if (!isStone(red, green, blue)) continue;
      const grain = noise(x * 0.11, y * 0.11) * 0.62 + noise(x * 0.46 + 4, y * 0.42) * 0.38;
      const mortar = noise(x * 0.035, y * 0.05) > 0.84 ? -6 : 0;
      const detail = (grain - 0.5) * 11 + mortar;
      copy[offset] = clampByte(red + detail);
      copy[offset + 1] = clampByte(green + detail * 0.94);
      copy[offset + 2] = clampByte(blue + detail * 0.88);
    }
  }
  return copy;
}

function lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function relightSunset(pixels, width, height, sky) {
  const copy = Buffer.from(pixels);
  const scaleX = W / width;
  const scaleY = H / height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const srcX = Math.min(W - 1, Math.floor(x * scaleX));
      const srcY = Math.min(H - 1, Math.floor(y * scaleY));
      if (sky[srcY * W + srcX]) {
        const t = Math.min(1, srcY / 300);
        let color = lerp([198, 146, 138], [214, 164, 136], Math.min(1, t * 1.35));
        color = lerp(color, [230, 184, 150], Math.max(0, (t - 0.42) / 0.58));
        const dx = x / width - 0.8;
        const dy = y / height - 0.16;
        const glow = Math.exp(-(dx * dx + dy * dy) * 26);
        const across = x / width;
        const dither = (hash(x, y) - 0.5) * 2.2;
        copy[offset] = clampByte(color[0] + across * 14 + glow * 36 + dither);
        copy[offset + 1] = clampByte(color[1] + across * 6 + glow * 18 + dither);
        copy[offset + 2] = clampByte(color[2] - across * 8 + glow * 4 + dither);
        continue;
      }
      const lum = (red + green + blue) / 3;
      const gain = 0.84 + 0.3 * (x / width);
      const water = srcY > 520 && blue > red + 8 && blue > 70 && green < blue + 10;
      const grass = green > red + 4 && green > blue && green > 36 && !water;
      if (water) {
        copy[offset] = clampByte(red * 0.62 * gain + 34);
        copy[offset + 1] = clampByte(green * 0.48 * gain + 20);
        copy[offset + 2] = clampByte(blue * 0.5 * gain + 12);
        continue;
      }
      if (grass) {
        copy[offset] = clampByte(red * 0.78 * gain + 28);
        copy[offset + 1] = clampByte(green * 0.66 * gain + 16);
        copy[offset + 2] = clampByte(blue * 0.38 * gain + 8);
        continue;
      }
      const shadowLift = (1 - lum / 255) * 16;
      const highlight = Math.max(0, lum - 150) * 0.28;
      copy[offset] = clampByte(red * 1.14 * gain + 12 + shadowLift + highlight);
      copy[offset + 1] = clampByte(green * 0.76 * gain + 5 + shadowLift * 0.42 + highlight * 0.4);
      copy[offset + 2] = clampByte(blue * 0.5 * gain + shadowLift * 0.12);
    }
  }
  return copy;
}

async function upscale(pixels) {
  return sharp(pixels, { raw: { width: W, height: H, channels: 3 } })
    .resize(OUT_W, OUT_H, { kernel: "lanczos3" })
    .sharpen({ sigma: 0.9, m1: 1.15, m2: 0.4 })
    .removeAlpha()
    .raw()
    .toBuffer();
}

async function save(pixels, name) {
  const file = path.join(root, name);
  await sharp(pixels, { raw: { width: OUT_W, height: OUT_H, channels: 3 } })
    .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toFile(file);
  const stat = fs.statSync(file);
  console.log(name, OUT_W, OUT_H, stat.size);
}

const day = await source("hogwarts-study-day.jpg");
const sky = floodSky(day);
const dayRows = clearSkyRows(day, sky);
const openSky = keepBrightWisps(day, absorbClouds(day, sky));
const dayClear = paintRows(day, openSky, dayRows);
const dayLarge = addStoneDetail(await upscale(dayClear), OUT_W, OUT_H);
await save(dayLarge, "hogwarts-study-day.jpg");

const sunset = relightSunset(dayLarge, OUT_W, OUT_H, openSky);
await save(sunset, "hogwarts-study-sunset.jpg");

const night = await source("hogwarts-study.jpg");
const nightLarge = await upscale(night);
await save(nightLarge, "hogwarts-study.jpg");
