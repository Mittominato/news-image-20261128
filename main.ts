// news-image-20261128
// "The World in One Image" — Saturday 28 November 2026.
// A deterministic Node 22 stdlib-only program that draws a 1024x1024
// newspaper front page entirely by hand: its own PNG encoder, its own
// 5x7 bitmap font, its own vector scenes. No image files, no network,
// no clock, no randomness — two runs produce a byte-identical PNG.
//
// Stories (all first reported 28 Nov 2026, public reporting):
//   1. Kunar, Afghanistan — blast beside a school kills 10, wounds ~110.
//   2. Taiwan — local elections; KMT holds Taipei, nuclear referendum.
//   3. Ukraine war — Russia claims a record 1,246 drones downed.
//   4. Myanmar — airstrike on a wedding venue kills about 20.
//   5. Victoria, Australia — conservatives end 12 years of Labor rule.
//   6. Falklands — tribunal rejects Argentina's oil-drilling bid.
// Footer: Kenya verdict, Spain's snap vote, world markets.

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

export const WIDTH = 1024;
export const HEIGHT = 1024;

// ---- palette (newsprint) ----
type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [22, 19, 16];
const RED: RGB = [166, 30, 34];
const BLUE: RGB = [31, 78, 121];
const GOLD: RGB = [176, 124, 22];
const GREY: RGB = [104, 97, 84];
const LINE: RGB = [190, 182, 164];
const ORANGE: RGB = [214, 110, 30];
const GREEN: RGB = [46, 110, 62];
const SKY: RGB = [214, 230, 238];
const CREAM2: RGB = [238, 231, 210];

// ---- raster ----
const img = Buffer.alloc(WIDTH * HEIGHT * 3);
for (let i = 0; i < WIDTH * HEIGHT; i++) {
  img[i * 3] = PAPER[0];
  img[i * 3 + 1] = PAPER[1];
  img[i * 3 + 2] = PAPER[2];
}

function setPx(x: number, y: number, c: RGB): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= WIDTH || iy >= HEIGHT) return;
  const o = (iy * WIDTH + ix) * 3;
  img[o] = c[0];
  img[o + 1] = c[1];
  img[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x | 0);
  const y0 = Math.max(0, y | 0);
  const x1 = Math.min(WIDTH, (x + w) | 0);
  const y1 = Math.min(HEIGHT, (y + h) | 0);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const o = (yy * WIDTH + xx) * 3;
      img[o] = c[0];
      img[o + 1] = c[1];
      img[o + 2] = c[2];
    }
  }
}

function hline(x: number, y: number, w: number, c: RGB, t = 1): void {
  fillRect(x, y, w, t, c);
}
function vline(x: number, y: number, h: number, c: RGB, t = 1): void {
  fillRect(x, y, t, h, c);
}
function frame(x: number, y: number, w: number, h: number, c: RGB, t = 2): void {
  hline(x, y, w, c, t);
  hline(x, y + h - t, w, c, t);
  vline(x, y, h, c, t);
  vline(x + w - t, y, h, c, t);
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  let ax = x0 | 0;
  let ay = y0 | 0;
  const bx = x1 | 0;
  const by = y1 | 0;
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setPx(ax, ay, c);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ax += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ay += sy;
    }
  }
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  const rr = r | 0;
  for (let dy = -rr; dy <= rr; dy++) {
    const half = Math.floor(Math.sqrt(rr * rr - dy * dy));
    for (let dx = -half; dx <= half; dx++) setPx(cx + dx, cy + dy, c);
  }
}
function ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
  const rr = r | 0;
  for (let a = 0; a < 360; a += 1) {
    const rad = (a * Math.PI) / 180;
    for (let k = 0; k < t; k++) {
      setPx(Math.round(cx + (rr - k) * Math.cos(rad)), Math.round(cy + (rr - k) * Math.sin(rad)), c);
    }
  }
}

// Scanline polygon fill (even-odd), points as [x, y] pairs.
function polyFill(pts: Array<[number, number]>, c: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        const t = (y - a[1]) / (b[1] - a[1]);
        xs.push(a[0] + t * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.ceil(xs[k]);
      const x1 = Math.floor(xs[k + 1]);
      for (let x = x0; x <= x1; x++) setPx(x, y, c);
    }
  }
}

function starburst(cx: number, cy: number, rOut: number, rIn: number, spikes: number, c: RGB): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const ang = (i * Math.PI) / spikes - Math.PI / 2;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  polyFill(pts, c);
}

// ---- PNG encoder (hand-built: CRC32 + chunk assembly, zlib deflate) ----
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let v = n;
  for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
  CRC_TABLE.push(v >>> 0);
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}
function encodePNG(w: number, h: number, rgb: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  // One filter byte (0 = none) per scanline, then raw RGB rows.
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    rgb.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- 5x7 bitmap font (hand-designed glyphs, one string per row) ----
const GLYPHS: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
};
const GLYPHS2: Record<string, string[]> = {
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".#.#.", ".....", ".....", ".....", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "%": ["#...#", "#..#.", "...#.", "..#..", ".#...", "#..#.", "#...#"],
  "&": [".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"],
  "+": [".....", "..#..", "..#..", ".###.", "..#..", "..#..", "....."],
  "=": [".....", ".....", ".###.", ".....", ".###.", ".....", "....."],
  "*": [".....", ".#.#.", "..#..", "#####", "..#..", ".#.#.", "....."],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "•": [".....", ".....", ".###.", ".###.", ".###.", ".....", "....."],
};
const FONT: Record<string, string[]> = { ...GLYPHS, ...GLYPHS2 };
const BLANK = [".....", ".....", ".....", ".....", ".....", ".....", "....."];

function drawGlyph(ch: string, x: number, y: number, s: number, c: RGB, bold = false): void {
  const g = FONT[ch] ?? BLANK;
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (g[r][col] === "#") {
        fillRect(x + col * s, y + r * s, s, s, c);
        if (bold) fillRect(x + col * s + 1, y + r * s, s, s, c);
      }
    }
  }
}

function textWidth(str: string, s: number): number {
  if (str.length === 0) return 0;
  return str.length * 6 * s - s;
}

function drawText(str: string, x: number, y: number, s: number, c: RGB, bold = false): void {
  for (let i = 0; i < str.length; i++) {
    drawGlyph(str[i], x + i * 6 * s, y, s, c, bold);
  }
}

function drawTextCentered(str: string, cx: number, y: number, s: number, c: RGB, bold = false): void {
  drawText(str, cx - Math.floor(textWidth(str, s) / 2), y, s, c, bold);
}

// Greedy word wrap on the 5x7 font; returns lines that fit maxW pixels.
function wrapText(text: string, maxW: number, s: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const cand = cur === "" ? w : cur + " " + w;
    if (textWidth(cand, s) <= maxW || cur === "") {
      cur = cand;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---- drawn scenes (one per story; vector shapes only) ----

// Lead: schoolhouse with a blast bursting above its roof.
function leadScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  // distant hills
  polyFill([[x, y + h], [x, y + h - 46], [x + 90, y + h - 20], [x + 170, y + h]], GREEN);
  polyFill([[x + w, y + h], [x + w - 120, y + h - 30], [x + w - 210, y + h - 14], [x + w, y + h - 6]], GREEN);
  // school building
  const bx = x + 26;
  const by = y + h - 118;
  fillRect(bx, by, 190, 96, CREAM2);
  frame(bx, by, 190, 96, INK, 2);
  polyFill([[bx - 12, by], [bx + 95, by - 42], [bx + 202, by]], RED);
  line(bx - 12, by, bx + 95, by - 42, INK);
  line(bx + 95, by - 42, bx + 202, by, INK);
  // windows + door
  for (const wx of [bx + 18, bx + 76, bx + 134]) {
    fillRect(wx, by + 22, 34, 30, BLUE);
    frame(wx, by + 22, 34, 30, INK, 2);
    vline(wx + 17, by + 22, 30, INK, 2);
  }
  fillRect(bx + 82, by + 60, 30, 36, INK);
  // flag on the roof
  vline(bx + 95, by - 62, 22, INK, 2);
  polyFill([[bx + 95, by - 62], [bx + 125, by - 55], [bx + 95, by - 48]], RED);
  // blast burst above the school
  starburst(x + w - 96, y + 78, 62, 30, 12, ORANGE);
  starburst(x + w - 96, y + 78, 44, 20, 12, RED);
  starburst(x + w - 96, y + 78, 24, 10, 10, GOLD);
  // smoke puffs
  disc(x + w - 150, y + 42, 14, GREY);
  disc(x + w - 130, y + 30, 10, GREY);
  disc(x + w - 52, y + 44, 12, GREY);
  // ground
  hline(x, y + h - 22, w, INK, 3);
}

// Taiwan: ballot box, a big tick, and a small flag.
function taiwanScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  // flag (simplified): red field, blue canton, white sun disc
  fillRect(x + 12, y + 8, 74, 40, RED);
  frame(x + 12, y + 8, 74, 40, INK, 2);
  fillRect(x + 12, y + 8, 34, 20, BLUE);
  disc(x + 29, y + 18, 6, PAPER);
  // ballot box
  const bx = x + 108;
  const by = y + 12;
  fillRect(bx, by + 12, 96, 34, CREAM2);
  frame(bx, by + 12, 96, 34, INK, 2);
  polyFill([[bx - 6, by + 12], [bx + 48, by - 6], [bx + 102, by + 12]], INK);
  fillRect(bx + 40, by + 2, 16, 4, INK);
  // paper slip going in
  polyFill([[bx + 66, by - 2], [bx + 84, by - 2], [bx + 80, by + 8], [bx + 70, by + 8]], PAPER);
  // big tick
  line(x + w - 62, y + h - 26, x + w - 42, y + h - 8, GREEN);
  line(x + w - 42, y + h - 8, x + w - 10, y + 12, GREEN);
  line(x + w - 62, y + h - 23, x + w - 42, y + h - 5, GREEN);
  line(x + w - 42, y + h - 5, x + w - 10, y + 15, GREEN);
}

// Ukraine: a quadcopter drone over a dark skyline.
function droneScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [26, 32, 46]);
  // stars
  for (const [sx, sy] of [[18, 10], [52, 22], [96, 8], [150, 18], [210, 10], [250, 24], [120, 30]] as const) {
    setPx(x + sx, y + sy, PAPER);
    setPx(x + sx + 1, y + sy, PAPER);
  }
  // skyline
  fillRect(x + 10, y + h - 30, 46, 30, INK);
  fillRect(x + 62, y + h - 42, 34, 42, INK);
  fillRect(x + 102, y + h - 24, 52, 24, INK);
  fillRect(x + 210, y + h - 36, 40, 36, INK);
  for (const [wx, wy] of [[22, 26], [34, 34], [70, 22], [80, 32], [120, 30], [222, 26]] as const) {
    fillRect(x + wx, y + h - wy, 5, 5, GOLD);
  }
  // drone body (enlarged so it reads at panel size)
  const cx = x + Math.floor(w / 2);
  const cy = y + 24;
  fillRect(cx - 32, cy - 7, 64, 14, GREY);
  frame(cx - 32, cy - 7, 64, 14, PAPER, 1);
  disc(cx, cy + 2, 6, RED);
  // arms + rotors
  for (const [rx, ry] of [[-46, -14], [46, -14], [-46, 14], [46, 14]] as const) {
    line(cx, cy, cx + rx, cy + ry, GREY);
    hline(cx + rx - 14, cy + ry - 2, 28, PAPER, 2);
    disc(cx + rx, cy + ry, 4, INK);
  }
}

// Myanmar: tiered pavilion roof with a small burst above it.
function weddingScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [244, 226, 196]);
  // pavilion: two stacked roofs
  polyFill([[x + 30, y + 34], [x + 130, y + 8], [x + 230, y + 34]], RED);
  polyFill([[x + 44, y + 44], [x + 130, y + 24], [x + 216, y + 44]], GOLD);
  fillRect(x + 52, y + 44, 156, 10, INK);
  fillRect(x + 66, y + 54, 128, 2, INK);
  // columns
  for (const px of [x + 66, x + 118, x + 170]) vline(px, y + 44, 12, INK, 3);
  // small burst above the roof
  starburst(x + w - 46, y + 16, 20, 9, 9, ORANGE);
  starburst(x + w - 46, y + 16, 11, 5, 9, RED);
  // ground line
  hline(x, y + h - 4, w, INK, 2);
}

// Victoria: ballot box, tick, and a rising sun.
function victoriaScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  disc(x + 34, y + 22, 16, GOLD);
  ring(x + 34, y + 22, 22, GOLD, 2);
  const bx = x + 92;
  const by = y + 14;
  fillRect(bx, by + 12, 96, 34, CREAM2);
  frame(bx, by + 12, 96, 34, INK, 2);
  polyFill([[bx - 6, by + 12], [bx + 48, by - 6], [bx + 102, by + 12]], BLUE);
  fillRect(bx + 40, by + 2, 16, 4, INK);
  line(x + w - 58, y + h - 24, x + w - 40, y + h - 8, GREEN);
  line(x + w - 40, y + h - 8, x + w - 12, y + 12, GREEN);
  line(x + w - 58, y + h - 21, x + w - 40, y + h - 5, GREEN);
  line(x + w - 40, y + h - 5, x + w - 12, y + 15, GREEN);
}

// Falklands: oil derrick over waves.
function rigScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  // derrick frame
  const bx = x + 96;
  line(bx, y + h - 14, bx + 34, y + 6, INK);
  line(bx + 68, y + h - 14, bx + 34, y + 6, INK);
  line(bx + 10, y + h - 14, bx + 58, y + h - 14, INK);
  line(bx + 14, y + 40, bx + 54, y + 40, INK);
  line(bx + 20, y + 24, bx + 48, y + 24, INK);
  fillRect(bx + 28, y + 2, 12, 10, RED);
  // drill pipe down to the sea
  vline(bx + 34, y + 12, y + h - 26 - (y + 12), INK, 2);
  // waves
  for (const wy of [y + h - 12, y + h - 6]) {
    for (let wx = x + 6; wx < x + w - 6; wx += 18) {
      line(wx, wy, wx + 9, wy - 4, BLUE);
      line(wx + 9, wy - 4, wx + 18, wy, BLUE);
    }
  }
  // gull
  line(x + 20, y + 12, x + 28, y + 8, INK);
  line(x + 28, y + 8, x + 36, y + 12, INK);
}

// Small globe for the "Also today" panel.
function globeIcon(x: number, y: number, r: number): void {
  ring(x, y, r, BLUE, 3);
  // latitude + longitude strokes
  hline(x - r + 3, y, r * 2 - 6, BLUE, 2);
  for (const off of [-Math.floor(r / 2), Math.floor(r / 2)]) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - off * off)));
    hline(x - half, y + off, half * 2, BLUE, 2);
  }
  for (let dy = -r + 2; dy <= r - 2; dy += 3) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)) / 2);
    vline(x - half, y + dy, 1, BLUE, 1);
    vline(x + half, y + dy, 1, BLUE, 1);
  }
}

// ---- stories (all caps: the font carries capitals, digits, punctuation) ----
import { createHash } from "node:crypto";

type Scene = (x: number, y: number, w: number, h: number) => void;
interface Story {
  kicker: string;
  headline: string;
  deck: string;
  scene: Scene;
}

const LEAD_KICKER = "AFGHANISTAN - DISASTER";
const LEAD_HEADLINE = "BLAST BESIDE SCHOOL KILLS 10, HURTS 110";
const LEAD_DECK =
  "AN EXPLOSION AT A DEPOT STORING MINING EXPLOSIVES BESIDE A MIDDLE SCHOOL IN ASADABAD, " +
  "KUNAR PROVINCE, KILLED 10 PEOPLE, MOST OF THEM STUDENTS, AND WOUNDED ABOUT 110 ON SATURDAY " +
  "MORNING. OFFICIALS BLAME NEGLIGENCE AT THE DEPOT; THE TOLL MAY RISE.";
const LEAD_SOURCE = "SOURCE: AP / REUTERS";

const STORIES: Story[] = [
  {
    kicker: "TAIWAN - ELECTION",
    headline: "KMT HOLDS TAIPEI AS TAIWAN VOTES",
    deck: "THE KUOMINTANG HOLDS TAIPEI AND NEW TAIPEI IN LOCAL POLLS.",
    scene: taiwanScene,
  },
  {
    kicker: "UKRAINE - WAR",
    headline: "RUSSIA CLAIMS RECORD DRONE HAUL",
    deck: "MOSCOW SAYS DEFENCES DOWNED 1,246 UKRAINIAN DRONES OVERNIGHT, A RECORD CLAIM.",
    scene: droneScene,
  },
  {
    kicker: "MYANMAR - CONFLICT",
    headline: "AIRSTRIKE HITS WEDDING, 20 DEAD",
    deck: "AN AIRSTRIKE HIT A WEDDING VENUE; ABOUT 20 DIED, CHILDREN AMONG THEM.",
    scene: weddingScene,
  },
  {
    kicker: "AUSTRALIA - ELECTION",
    headline: "VICTORIA TURNS AFTER 12 YEARS",
    deck: "COALITION WINS A LANDSLIDE IN VICTORIA; JESS WILSON TO BE PREMIER.",
    scene: victoriaScene,
  },
  {
    kicker: "FALKLANDS - JUSTICE",
    headline: "TRIBUNAL REJECTS FALKLANDS BID",
    deck: "TRIBUNAL REJECTS ARGENTINA'S BID TO HALT FALKLANDS OIL DRILLING, 18-3.",
    scene: rigScene,
  },
];

const ALSO_TODAY: string[] = [
  "KENYA: CULT LEADER GUILTY OF 123 FOLLOWERS' DEATHS.",
  "SPAIN: SNAP ELECTION ON SUNDAY; THE RIGHT LEADS THE POLLS.",
  "MARKETS: S&P 500 +1.6%; FTSE +0.8%; BRENT $90.84; GOLD $3,668.50.",
];

// ---- layout ----
const M = 36; // page margin
const CW = WIDTH - 2 * M; // 952

function masthead(): void {
  hline(M, 24, CW, INK, 3);
  drawTextCentered("SATURDAY, 28 NOVEMBER 2026", WIDTH / 2, 34, 2, GREY, true);
  drawTextCentered("THE WORLD", WIDTH / 2, 54, 9, INK, true);
  drawTextCentered("IN ONE IMAGE", WIDTH / 2, 124, 4, RED, true);
  hline(M, 156, CW, INK, 2);
  hline(M, 161, CW, INK, 5);
}

function lead(): void {
  const x = M;
  const y = 174;
  const w = CW;
  const h = 288;
  frame(x, y, w, h, INK, 2);
  // scene box on the right
  const sx = x + w - 372;
  const sy = y + 16;
  const sw = 356;
  const sh = h - 32;
  frame(sx, sy, sw, sh, INK, 2);
  leadScene(sx + 2, sy + 2, sw - 4, sh - 4);
  // text column on the left
  const tx = x + 16;
  const tw = sx - x - 32;
  drawText(LEAD_KICKER, tx, y + 18, 2, RED, true);
  const head = wrapText(LEAD_HEADLINE, tw, 4);
  head.forEach((ln, i) => drawText(ln, tx, y + 44 + i * 30, 4, INK, true));
  const deck = wrapText(LEAD_DECK, tw, 2);
  deck.forEach((ln, i) => drawText(ln, tx, y + 116 + i * 15, 2, INK));
  drawText(LEAD_SOURCE, tx, y + h - 30, 2, GREY, true);
}

function storyPanel(s: Story, x: number, y: number): void {
  const w = 309;
  const h = 216;
  frame(x, y, w, h, INK, 2);
  const ix = x + 12;
  const iw = w - 24;
  // scene strip
  frame(ix, y + 8, iw, 56, INK, 1);
  s.scene(ix + 1, y + 9, iw - 2, 54);
  drawText(s.kicker, ix, y + 72, 2, RED, true);
  const head = wrapText(s.headline, iw, 3);
  head.slice(0, 3).forEach((ln, i) => drawText(ln, ix, y + 92 + i * 21, 3, INK, true));
  const deck = wrapText(s.deck, iw, 2);
  deck.slice(0, 4).forEach((ln, i) => drawText(ln, ix, y + 156 + i * 14, 2, INK));
}

function alsoToday(x: number, y: number): void {
  const w = 309;
  const h = 216;
  frame(x, y, w, h, INK, 2);
  fillRect(x + 2, y + 2, w - 4, 30, CREAM2);
  hline(x + 2, y + 32, w - 4, INK, 2);
  drawText("ALSO TODAY", x + 12, y + 10, 3, INK, true);
  globeIcon(x + w - 26, y + 17, 12);
  let cy = y + 44;
  for (const item of ALSO_TODAY) {
    const lines = wrapText(item, w - 24, 2);
    lines.slice(0, 3).forEach((ln, i) => drawText(ln, x + 12, cy + i * 15, 2, INK));
    cy += lines.slice(0, 3).length * 15 + 12;
  }
}

function footer(): void {
  hline(M, 934, CW, INK, 2);
  drawTextCentered("SOURCES: AP / REUTERS / ONE TURN / HORIZON", WIDTH / 2, 946, 2, GREY, true);
  drawTextCentered(
    "DRAWN IN CODE - HAND-BUILT PNG ENCODER, 5X7 BITMAP FONT, NO PHOTOS, NO NETWORK.",
    WIDTH / 2,
    968,
    2,
    GREY,
  );
}

// ---- main ----
function main(): void {
  masthead();
  lead();
  const gy1 = 476;
  const gy2 = 704;
  const gx = [M, M + 321, M + 642];
  storyPanel(STORIES[0], gx[0], gy1);
  storyPanel(STORIES[1], gx[1], gy1);
  storyPanel(STORIES[2], gx[2], gy1);
  storyPanel(STORIES[3], gx[0], gy2);
  storyPanel(STORIES[4], gx[1], gy2);
  alsoToday(gx[2], gy2);
  footer();

  const png = encodePNG(WIDTH, HEIGHT, img);
  const outDir = resolve(process.argv[2] ?? process.env.MAKEFUN_OUTPUT_DIR ?? "./output");
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, "entry.png");
  writeFileSync(out, png);
  const hash = createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${out} (${png.length} bytes, 1024x1024, sha256 ${hash})`);
}

main();
