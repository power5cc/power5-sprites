#!/usr/bin/env node
// Makes the "Basic Sprites" pack (basic-sprites/): small,
// self-made pictures and sprite sheets for scene objects, MIT like the rest of power5.js.
//   node tools/make-basic-sprites.js && node tools/make-manifest.js
// Every picture is drawn here from shapes (4×4 samples per pixel, so the edges are smooth)
// and written as a PNG with Node's own zlib. A sheet's frames go left to right in one row;
// pack.json says each sheet's frame size and animations, so picking one fills them in.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'basic-sprites');
const S = 32; // frame size

// ── PNG ──
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ── drawing: a frame is a list of layers, bottom first; each layer is
// [test(x, y) → true where it covers, colour]. x, y run 0..32 across the frame.
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];
const circle = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const ellipse = (cx, cy, rx, ry) => (x, y) => rx > 0 && ry > 0 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const ring = (cx, cy, rx, ry, t) => (x, y) => ellipse(cx, cy, rx, ry)(x, y) && !ellipse(cx, cy, rx - t, ry - t)(x, y);
const and = (a, b) => (x, y) => a(x, y) && b(x, y);
const not = (a) => (x, y) => !a(x, y);
function poly(pts) {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}
function draw(sheet, frameIndex, layers) {
  const { w, buf } = sheet;
  const ox = frameIndex * S;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
      const x = px + (sx + 0.5) / 4, y = py + (sy + 0.5) / 4;
      let c = null;
      for (let i = layers.length - 1; i >= 0; i--) if (layers[i][0](x, y)) { c = layers[i][1]; break; }
      if (c) { const k = c[3] / 255; r += c[0] * k; g += c[1] * k; b += c[2] * k; a += k; }
    }
    const i = ((py * w) + ox + px) * 4;
    if (a) { buf[i] = Math.round(r / a); buf[i + 1] = Math.round(g / a); buf[i + 2] = Math.round(b / a); buf[i + 3] = Math.round(255 * a / 16); }
  }
}
function sheet(frames, fn) {
  const s = { w: S * frames, h: S, buf: Buffer.alloc(S * frames * S * 4) };
  for (let f = 0; f < frames; f++) draw(s, f, fn(f, frames));
  return png(s.w, s.h, s.buf);
}

// ── the pictures ──
const PICS = [];
const add = (folder, name, about, frames, fn, sprite) => PICS.push({ folder, name, about, frames, fn, sprite });

add('Things', 'Crate', 'A wooden crate, 32 × 32.', 1, () => [
  [rect(1, 1, 31, 31), hex('#8a5a2b')],
  [rect(3, 3, 29, 29), hex('#c48a4a')],
  [poly([[3, 6], [6, 3], [29, 26], [26, 29]]), hex('#8a5a2b')],
  [rect(3, 14, 29, 18), hex('#a36d36')],
  [circle(5, 5, 1.2), hex('#4a3018')], [circle(27, 5, 1.2), hex('#4a3018')], [circle(5, 27, 1.2), hex('#4a3018')], [circle(27, 27, 1.2), hex('#4a3018')],
]);
const star = (cx, cy, R, r, n = 5, turn = -Math.PI / 2) => poly([...Array(n * 2)].map((_, i) => {
  const a = turn + (i * Math.PI) / n, d = i % 2 ? r : R;
  return [cx + d * Math.cos(a), cy + d * Math.sin(a)];
}));
add('Things', 'Star', 'A yellow star, 32 × 32.', 1, () => [
  [star(16, 17, 15.5, 7), hex('#d99a00')],
  [star(16, 17, 13, 5.6), hex('#ffd23f')],
  [ellipse(12, 12, 2.5, 1.5), hex('#fff3b0')],
]);
const heart = (cx, cy, k) => (x, y) => { const X = (x - cx) / k, Y = -(y - cy) / k; return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 <= 0; };
add('Things', 'Heart', 'A red heart, for lives or health, 32 × 32.', 1, () => [
  [heart(16, 15, 13), hex('#a51d2d')],
  [heart(16, 15, 11.5), hex('#e5383b')],
  [ellipse(10.5, 10, 2.5, 1.8), hex('#ff9e9e')],
]);
add('Things', 'Spikes', 'A row of spikes, 32 × 32: touch it and you lose.', 1, () => [
  [poly([[0, 31], [4, 14], [8, 31], [12, 14], [16, 31], [20, 14], [24, 31], [28, 14], [32, 31]]), hex('#7c8594')],
  [poly([[2, 31], [4, 20], [6, 31], [10, 31], [12, 20], [14, 31], [18, 31], [20, 20], [22, 31], [26, 31], [28, 20], [30, 31]]), hex('#c3c9d3')],
  [rect(0, 29, 32, 32), hex('#4a5160')],
]);

// a coin turning round: 8 frames
add('Animated', 'Coin', 'A spinning coin, 8 frames of 32 × 32 (spin, 12 fps).', 8, (f) => {
  const w = Math.max(1.5, 13 * Math.abs(Math.cos((f / 8) * Math.PI)));
  const edge = f === 4 ? [] : [[ellipse(16, 16, w * 0.55, 9), hex('#ffe066')], [and(ellipse(16, 16, w * 0.3, 6), not(ellipse(16 - w * 0.08, 16, w * 0.22, 5))), hex('#d99a00')]];
  return [[ellipse(16, 16, w + 0.5, 14), hex('#b37400')], [ellipse(16, 16, w - 1.2, 12.5), hex('#ffc300')], ...edge];
}, { frameWidth: S, frameHeight: S, animations: { spin: { frames: '0-7', fps: 12 } }, play: 'spin' });

// a green blob: idle (4 frames, breathing), hop (6 frames)
function blob(sx, sy, lift, look) {
  const cy = 31 - 11 * sy - lift;
  const body = (x, y) => ellipse(16, cy, 13 * sx, 11 * sy)(x, y) && y <= 31 - lift;
  const eye = (ex) => [[ellipse(ex + look, cy - 3 * sy, 2.6, 3.4 * sy), hex('#ffffff')], [circle(ex + look * 1.6, cy - 2.6 * sy, 1.4), hex('#1d1d2b')]];
  return [
    [ellipse(16, 31, 10 * sx * (1 - lift / 20), 1.6), [0, 0, 0, 70]],
    [body, hex('#2f9e44')],
    [(x, y) => body(x, y) && ellipse(16, cy + 1, 11.5 * sx, 9.5 * sy)(x, y), hex('#51cf66')],
    [ellipse(10, cy - 6 * sy, 3, 1.8), hex('#b2f2bb')],
    ...eye(11), ...eye(21),
  ];
}
const HOP = [[1.15, 0.85, 0], [0.95, 1.08, 3], [0.92, 1.1, 6], [0.95, 1.06, 4.5], [1.05, 0.95, 1.5], [1.2, 0.8, 0]];
add('Animated', 'Blob', 'A green blob, 10 frames of 32 × 32: idle (0-3, 6 fps) and hop (4-9, 12 fps).', 10, (f) => {
  if (f < 4) { const t = Math.sin((f / 4) * Math.PI * 2); return blob(1 + 0.04 * t, 1 - 0.05 * t, 0, 0); }
  const [sx, sy, lift] = HOP[f - 4];
  return blob(sx, sy, lift, 1.5);
}, { frameWidth: S, frameHeight: S, animations: { idle: { frames: '0-3', fps: 6 }, hop: { frames: '4-9', fps: 12 } }, play: 'idle' });

// a little bird flapping: 4 frames
add('Animated', 'Bird', 'A bird flapping its wings, 4 frames of 32 × 32 (fly, 10 fps). It faces right.', 4, (f) => {
  const wing = [-10, -4, 6, -4][f];
  return [
    [ellipse(15, 17, 10, 7.5), hex('#1971c2')],
    [ellipse(16, 19, 7, 4.5), hex('#a5d8ff')],
    [poly([[3, 14], [7, 17], [3, 20]]), hex('#1864ab')],
    [poly([[24, 15], [30, 17], [24, 19]]), hex('#f59f00')],
    [circle(20.5, 14, 2), hex('#ffffff')], [circle(21.2, 14, 1), hex('#111111')],
    [poly([[9, 16], [19, 16], [13 + wing * 0.2, 16 + wing], [8, 16 + wing * 0.8]]), hex('#0b4f8a')],
    [poly([[10.5, 16.6], [17.5, 16.6], [13 + wing * 0.15, 16 + wing * 0.8], [9.5, 16 + wing * 0.65]]), hex('#4dabf7')],
  ];
}, { frameWidth: S, frameHeight: S, animations: { fly: { frames: '0-3', fps: 10 } }, play: 'fly' });

// ── write them ──
const files = {};
for (const p of PICS) {
  const dir = path.join(OUT, p.folder);
  fs.mkdirSync(dir, { recursive: true });
  const rel = p.folder + '/' + p.name + '.png';
  fs.writeFileSync(path.join(OUT, rel), sheet(p.frames, p.fn));
  files[rel] = { about: p.about, size: [S * p.frames, S] };
  if (p.sprite) files[rel].sprite = p.sprite;
}
fs.writeFileSync(path.join(OUT, 'pack.json'), JSON.stringify({
  name: 'Basic Sprites',
  description: 'Small pictures and sprite sheets for scene objects: a crate, a star, a heart, spikes, and a spinning coin, a hopping blob and a flapping bird. Drawn by tools/make-basic-sprites.js.',
  credit: 'power5.js',
  license: 'MIT',
  files,
}, null, 1) + '\n');
console.log('Basic Sprites: ' + PICS.length + ' pictures in ' + path.relative(process.cwd(), OUT));
