/**
 * Pure monotone-cubic (Fritsch-Carlson) keyframe & story-time utilities
 * matching the exact Energy Fibres scroll-driven specification.
 */

export interface Keyframe {
  t: number;
  v: number;
}

export interface MonoTrack {
  sample: (tau: number) => number;
}

const S_STOPS = [0, 2.5, 3.0, 10.5, 11.1, 18.0];
const TAU_STOPS = [3.2, 5.7, 7.0, 14.5, 15.7, 22.6];

/** Piecewise-linear mapping from smoothed scroll units s (0..18) to story time tau (3.2..22.6). */
export function scrollToTau(s: number): number {
  if (s <= S_STOPS[0]!) return TAU_STOPS[0]!;
  const last = S_STOPS.length - 1;
  if (s >= S_STOPS[last]!) return TAU_STOPS[last]!;
  for (let i = 0; i < last; i++) {
    const s0 = S_STOPS[i]!;
    const s1 = S_STOPS[i + 1]!;
    if (s <= s1) {
      const f = (s - s0) / (s1 - s0);
      return TAU_STOPS[i]! + (TAU_STOPS[i + 1]! - TAU_STOPS[i]!) * f;
    }
  }
  return TAU_STOPS[last]!;
}

/** Smooth exponential follow for Lenis-like scroll glide. */
export function smoothFollow(current: number, target: number, dtMs: number, tauMs = 150): number {
  const k = Math.exp(-Math.max(0, dtMs) / tauMs);
  return target + (current - target) * k;
}

/** Clamp helper */
export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Fritsch–Carlson monotone cubic Hermite interpolation with flat end tangents.
 * Guarantees zero overshoot and silky reverse scrubbing.
 */
export function createMonoTrack(points: [number, number][]): MonoTrack {
  const n = points.length;
  if (n === 0) return { sample: () => 0 };
  if (n === 1) return { sample: () => points[0]![1] };

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const dx: number[] = new Array(n - 1);
  const m: number[] = new Array(n - 1);

  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-6, xs[i + 1]! - xs[i]!);
    m[i] = (ys[i + 1]! - ys[i]!) / dx[i]!;
  }

  const tang: number[] = new Array(n).fill(0);
  // Flat end tangents for soft settle
  tang[0] = 0;
  tang[n - 1] = 0;

  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1]! * m[i]! <= 0) {
      tang[i] = 0;
    } else {
      tang[i] = (m[i - 1]! + m[i]!) * 0.5;
    }
  }

  // Enforce monotonicity condition
  for (let i = 0; i < n - 1; i++) {
    const mi = m[i]!;
    if (Math.abs(mi) < 1e-8) {
      tang[i] = 0;
      tang[i + 1] = 0;
    } else {
      const a = tang[i]! / mi;
      const b = tang[i + 1]! / mi;
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        tang[i] = t * a * mi;
        tang[i + 1] = t * b * mi;
      }
    }
  }

  return {
    sample(tau: number): number {
      if (tau <= xs[0]!) return ys[0]!;
      if (tau >= xs[n - 1]!) return ys[n - 1]!;
      let lo = 0;
      let hi = n - 2;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tau > xs[mid + 1]!) lo = mid + 1;
        else hi = mid;
      }
      const h = dx[lo]!;
      const t = (tau - xs[lo]!) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      return h00 * ys[lo]! + h10 * h * tang[lo]! + h01 * ys[lo + 1]! + h11 * h * tang[lo + 1]!;
    },
  };
}

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/#+-';

/**
 * Pure left-to-right text scramble helper (0.028s per glyph per build brief).
 */
export function scrambleText(target: string, elapsedSec: number, perGlyphSec = 0.028): { resolved: string; scrambled: string } {
  if (elapsedSec <= 0) {
    return {
      resolved: '',
      scrambled: target.replace(/[^\s]/g, (ch, idx) => SCRAMBLE_CHARS[(idx * 7 + 3) % SCRAMBLE_CHARS.length] ?? ch),
    };
  }
  const doneCount = Math.floor(elapsedSec / perGlyphSec);
  if (doneCount >= target.length) {
    return { resolved: target, scrambled: '' };
  }
  const resolved = target.slice(0, doneCount);
  const rest = target.slice(doneCount);
  const tick = Math.floor(elapsedSec * 24);
  let scrambled = '';
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i]!;
    if (ch === ' ' || ch === '\n') {
      scrambled += ch;
    } else {
      scrambled += SCRAMBLE_CHARS[(i * 11 + tick * 5) % SCRAMBLE_CHARS.length] ?? ch;
    }
  }
  return { resolved, scrambled };
}
