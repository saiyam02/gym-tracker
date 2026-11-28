// Generates PNG app icons (lime dumbbell on dark background) with zero dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [10, 10, 11];
const FG = [198, 244, 50];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function icon(size) {
  const px = Buffer.alloc(size * size * 3);
  const s = size / 512; // design on a 512 grid
  // dumbbell rectangles: [x, y, w, h, radius]
  const rects = [
    [96, 236, 320, 40, 8],   // bar
    [116, 166, 52, 180, 14], // inner plates
    [344, 166, 52, 180, 14],
    [70, 196, 40, 120, 12],  // outer plates
    [402, 196, 40, 120, 12],
  ].map((r) => r.map((v) => v * s));
  const inRect = (x, y, [rx, ry, w, h, r]) => {
    if (x < rx || x > rx + w || y < ry || y > ry + h) return false;
    const cx = Math.min(Math.max(x, rx + r), rx + w - r);
    const cy = Math.min(Math.max(y, ry + r), ry + h - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = rects.some((r) => inRect(x + 0.5, y + 0.5, r)) ? FG : BG;
      px.set(c, (y * size + x) * 3);
    }
  }
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', icon(192));
writeFileSync('public/icon-512.png', icon(512));
writeFileSync('public/apple-touch-icon.png', icon(180));
writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#0a0a0b"/><g fill="#c6f432"><rect x="96" y="236" width="320" height="40" rx="8"/><rect x="116" y="166" width="52" height="180" rx="14"/><rect x="344" y="166" width="52" height="180" rx="14"/><rect x="70" y="196" width="40" height="120" rx="12"/><rect x="402" y="196" width="40" height="120" rx="12"/></g></svg>`);
console.log('Icons written to public/');
