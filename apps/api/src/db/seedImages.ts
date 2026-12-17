import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Minimal deterministic pure-Node PNG encoder so seeded civic evidence images are genuine raster PNGs
// readable by both browsers and Python Pillow's CV/embedding pipeline.

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 3;
      const dst = y * stride + 1 + x * 3;
      raw[dst] = rgb[src];
      raw[dst + 1] = rgb[src + 1];
      raw[dst + 2] = rgb[src + 2];
    }
  }

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hashNoise(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

type SceneType =
  | 'pothole_before'
  | 'pothole_after'
  | 'garbage_before'
  | 'garbage_after'
  | 'water_before'
  | 'water_after'
  | 'streetlight_before'
  | 'streetlight_after'
  | 'manhole_before'
  | 'manhole_after'
  | 'drainage_before'
  | 'infra_before'
  | 'dumping_before';

function renderScene(scene: SceneType, variant = 1): Buffer {
  const w = 320;
  const h = 220;
  const rgb = new Uint8Array(w * h * 3);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3;
      const n = hashNoise(x, y, variant * 17);
      const nx = (x - w / 2) / (w / 2);
      const ny = (y - h / 2) / (h / 2);
      let r = 100, g = 104, b = 110;

      if (scene === 'pothole_before' || scene === 'pothole_after') {
        // Textured Indian asphalt road with yellow lane markings
        const grain = (n - 0.5) * 26;
        r = 76 + grain;
        g = 79 + grain;
        b = 84 + grain;
        // Curb on top
        if (y < 28) {
          const stripe = Math.floor(x / 36) % 2 === 0;
          r = stripe ? 230 : 35;
          g = stripe ? 185 : 38;
          b = stripe ? 32 : 42;
        }
        // Center dashed road line
        if (y > 184 && y < 194 && Math.floor(x / 42) % 2 === 0) {
          r = 235; g = 232; b = 218;
        }
        if (scene === 'pothole_before') {
          // Deep irregular asphalt crater with rainwater rim
          const d = Math.sqrt((nx * 1.1) ** 2 + (ny * 1.45) ** 2) + (hashNoise(Math.floor(x / 8), Math.floor(y / 8), variant) - 0.5) * 0.16;
          if (d < 0.42) {
            r = 22 + n * 18;
            g = 24 + n * 18;
            b = 29 + n * 24;
          } else if (d < 0.52) {
            r = 128 + grain;
            g = 114 + grain;
            b = 98 + grain;
          }
        } else {
          // Freshly paved dark-gray bitumen patch (smooth, flat, intact)
          if (Math.abs(nx) < 0.48 && Math.abs(ny) < 0.42) {
            r = 62 + grain * 0.4;
            g = 66 + grain * 0.4;
            b = 72 + grain * 0.4;
          }
        }
      } else if (scene === 'garbage_before' || scene === 'garbage_after' || scene === 'dumping_before') {
        // Concrete footpath & wall
        r = y < 65 ? 186 + (n - 0.5) * 18 : 138 + (n - 0.5) * 20;
        g = y < 65 ? 182 + (n - 0.5) * 18 : 135 + (n - 0.5) * 20;
        b = y < 65 ? 172 + (n - 0.5) * 18 : 128 + (n - 0.5) * 20;
        if (scene === 'garbage_before' || scene === 'dumping_before') {
          // Multi-color overflowing waste mound (high color entropy & saturation)
          const mound = ny > -0.25 + Math.abs(nx) * 0.55;
          if (mound) {
            const cell = hashNoise(Math.floor(x / 10), Math.floor(y / 10), variant * 7);
            if (cell < 0.22) { r = 215; g = 55; b = 45; }
            else if (cell < 0.44) { r = 42; g = 148; b = 205; }
            else if (cell < 0.64) { r = 232; g = 195; b = 45; }
            else if (cell < 0.82) { r = 74; g = 145; b = 62; }
            else { r = 92; g = 74; b = 56; }
            r += (n - 0.5) * 30; g += (n - 0.5) * 30; b += (n - 0.5) * 30;
          }
        } else {
          // Swept clean sidewalk + neat green municipal bin
          if (x > 215 && x < 268 && y > 72 && y < 168) {
            r = 26; g = 132; b = 74;
          }
        }
      } else if (scene === 'water_before' || scene === 'water_after' || scene === 'drainage_before') {
        const grain = (n - 0.5) * 18;
        r = 112 + grain; g = 114 + grain; b = 118 + grain;
        if (scene === 'water_before' || scene === 'drainage_before') {
          const pool = Math.sqrt((nx * 0.85) ** 2 + ((ny - 0.12) * 1.25) ** 2);
          if (pool < 0.62) {
            const ripple = Math.sin(x * 0.18 + y * 0.12) * 16;
            r = (scene === 'water_before' ? 42 : 52) + ripple;
            g = (scene === 'water_before' ? 118 : 88) + ripple;
            b = (scene === 'water_before' ? 186 : 112) + ripple;
          }
        }
      } else if (scene === 'streetlight_before' || scene === 'streetlight_after') {
        // Night street scene
        r = 16 + n * 10; g = 20 + n * 12; b = 32 + n * 14;
        // Streetlight pole
        if (Math.abs(x - 160) < 6 && y > 35) {
          r = 85; g = 92; b = 104;
        }
        if (y > 38 && y < 48 && x > 140 && x < 210) {
          r = 110; g = 116; b = 124;
        }
        if (scene === 'streetlight_after') {
          // Warm working LED glow cone illuminating the street
          const dist = Math.sqrt((x - 196) ** 2 + (y - 54) ** 2);
          const glow = Math.max(0, 1 - dist / 165);
          r = Math.min(255, r + glow * 235);
          g = Math.min(255, g + glow * 210);
          b = Math.min(255, b + glow * 135);
        }
      } else if (scene === 'manhole_before' || scene === 'manhole_after') {
        const grain = (n - 0.5) * 20;
        r = 88 + grain; g = 90 + grain; b = 94 + grain;
        const d = Math.sqrt(nx * nx * 1.4 + ny * ny * 1.4);
        if (scene === 'manhole_before') {
          if (d < 0.36) {
            r = 12 + n * 8; g = 14 + n * 8; b = 18 + n * 8;
          } else if (d < 0.44) {
            r = 195; g = 88; b = 42; // broken concrete rim
          }
        } else {
          if (d < 0.42) {
            const ring = Math.sin(d * 55) > 0 ? 12 : -8;
            r = 102 + ring; g = 106 + ring; b = 112 + ring; // sealed cast-iron cover
          }
        }
      } else {
        // Damaged infrastructure (broken footpath / railing)
        const grain = (n - 0.5) * 22;
        r = 124 + grain; g = 118 + grain; b = 112 + grain;
        if (Math.abs(y - (110 + Math.sin(x * 0.08) * 18)) < 14) {
          r = 45 + grain; g = 42 + grain; b = 38 + grain;
        }
      }

      rgb[idx] = Math.max(0, Math.min(255, Math.round(r)));
      rgb[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      rgb[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  return encodePng(w, h, rgb);
}

export function ensureSeedImages(uploadsDir: string): Record<SceneType, string> {
  const seedDir = path.join(uploadsDir, 'seed');
  fs.mkdirSync(seedDir, { recursive: true });

  const scenes: SceneType[] = [
    'pothole_before',
    'pothole_after',
    'garbage_before',
    'garbage_after',
    'water_before',
    'water_after',
    'streetlight_before',
    'streetlight_after',
    'manhole_before',
    'manhole_after',
    'drainage_before',
    'infra_before',
    'dumping_before',
  ];

  const urls = {} as Record<SceneType, string>;
  scenes.forEach((scene, i) => {
    const filename = `${scene}.png`;
    const filePath = path.join(seedDir, filename);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, renderScene(scene, i + 1));
    }
    urls[scene] = `/uploads/seed/${filename}`;
  });
  return urls;
}
