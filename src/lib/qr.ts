/**
 * Lightweight zero-dependency QR code generator (Version 1–4, Byte mode, ECC Level M/L)
 * Keeps ClassPulse free of external QR/scanner libraries per docs/MISSION.md.
 * Supports URLs up to 78 ASCII characters (plenty for https://<domain>/join?code=XXXXXX).
 * For longer strings, gracefully falls back to displaying a crisp typographic code card.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255] ?? 0;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i] ?? 1;
    for (let j = 0; j < poly.length; j++) {
      next[j] = (next[j] ?? 0) ^ (poly[j] ?? 0);
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(poly[j] ?? 0, factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], ecCount: number): number[] {
  const gen = rsGenerator(ecCount);
  const res = new Array<number>(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ (res[0] ?? 0);
    res.shift();
    res.push(0);
    for (let i = 0; i < ecCount; i++) {
      res[i] = (res[i] ?? 0) ^ gfMul(gen[i + 1] ?? 0, factor);
    }
  }
  return res;
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  align: number[];
}

// Level L specs (Versions 1..5, single block — simple, reliable, scannable)
const SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, align: [6, 30] },
];

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

function placeFinder(m: boolean[][], reserved: boolean[][], r: number, c: number): void {
  const size = m.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const onBorder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark =
        onBorder &&
        (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      m[rr]![cc] = dark;
      reserved[rr]![cc] = true;
    }
  }
}

function placeAlignment(m: boolean[][], reserved: boolean[][], cr: number, cc: number): void {
  if (reserved[cr]?.[cc]) return;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const rr = cr + dr;
      const cc2 = cc + dc;
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      m[rr]![cc2] = dark;
      reserved[rr]![cc2] = true;
    }
  }
}

// Format bits for ECC Level L (01) + Mask 0 (000) after BCH + XOR mask 0x5412
const FORMAT_BITS_L_MASK0 = 0x77c4; // 111011111000100

function placeFormat(m: boolean[][], bits: number): void {
  const size = m.length;
  for (let i = 0; i < 15; i++) {
    const bit = ((bits >> i) & 1) === 1;
    // Vertical + top-left
    if (i < 6) m[i]![8] = bit;
    else if (i < 8) m[i + 1]![8] = bit;
    else m[size - 15 + i]![8] = bit;
    // Horizontal
    if (i < 8) m[8]![size - i - 1] = bit;
    else if (i < 9) m[8]![15 - i] = bit;
    else m[8]![14 - i] = bit;
  }
}

export function encodeQrMatrix(text: string): QrMatrix | null {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = SPECS.find((s) => bytes.length + 2 <= s.dataCodewords);
  if (!spec) return null;

  // Build bit stream: Byte mode (0100), 8-bit length, payload, terminator, padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | (bits[i + j] ?? 0);
    data.push(val);
  }
  const pads = [0xec, 0x11];
  let pi = 0;
  while (data.length < spec.dataCodewords) {
    data.push(pads[pi % 2]!);
    pi++;
  }

  const ec = rsEncode(data, spec.ecCodewords);
  const codewords = [...data, ...ec];
  const cwBits: number[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) cwBits.push((cw >> i) & 1);
  }

  const size = spec.size;
  const m: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  placeFinder(m, reserved, 0, 0);
  placeFinder(m, reserved, 0, size - 7);
  placeFinder(m, reserved, size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    m[6]![i] = i % 2 === 0;
    reserved[6]![i] = true;
    m[i]![6] = i % 2 === 0;
    reserved[i]![6] = true;
  }

  if (spec.align.length >= 2) {
    for (const ar of spec.align) {
      for (const ac of spec.align) {
        placeAlignment(m, reserved, ar, ac);
      }
    }
  }

  // Reserve format info cells + dark module
  for (let i = 0; i < 9; i++) {
    reserved[8]![i] = true;
    reserved[i]![8] = true;
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8]![i] = true;
    reserved[i]![8] = true;
  }
  m[size - 8]![8] = true;
  reserved[size - 8]![8] = true;

  // Zigzag placement with Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  let goingUp = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = goingUp ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (c < 0 || reserved[r]![c]) continue;
        const bit = bitIdx < cwBits.length ? cwBits[bitIdx]! === 1 : false;
        bitIdx++;
        const masked = (r + c) % 2 === 0 ? !bit : bit;
        m[r]![c] = masked;
      }
    }
    goingUp = !goingUp;
  }

  placeFormat(m, FORMAT_BITS_L_MASK0);
  return { size, modules: m };
}
