#!/usr/bin/env python3
"""
ClassPulse v7 — Flagship 60s App Interface Walkthrough & Promo Reel
Showcases the REAL ClassPulse pastel clay Bento UI (exact CSS tokens from src/index.css)
and REAL 10-DEMO class data (src/lib/showcaseFallback.ts) inside a gleaming floating phone
mockup — plus Chaos Hook, live Light<->Dark flip, trust badges, and seamless loop!

Specs: 1080x1920, 30fps, exact 60.000s, H.264 yuv420p +faststart, AAC 48kHz stereo.
Zero top progress bar | Zero face overlap | Pure symbolic 3D clay logo (after 3s).
"""
import math
import subprocess
import sys
import wave
from pathlib import Path

sys.path.insert(0, "/tmp/pylibs")

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
IMG_DIR = ROOT / "assets" / "img"
AUDIO_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "renders"
TMP_DIR = Path("/tmp/v7-tour-tmp")
OUT_DIR.mkdir(parents=True, exist_ok=True)
TMP_DIR.mkdir(parents=True, exist_ok=True)

FFMPEG = "/tmp/reel-tools/node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
FFPROBE = "/tmp/reel-tools/node_modules/@ffprobe-installer/linux-x64/ffprobe"
LOGO_PATH = Path("/home/user/classpulse/public/logo-mark.png")

W, H, FPS, SR = 1080, 1920, 30, 48000
TARGET_DUR = 60.00

F_PJS_8 = "/tmp/fonts/plus-jakarta-sans-latin-800-normal.ttf"
F_PJS_7 = "/tmp/fonts/plus-jakarta-sans-latin-700-normal.ttf"
F_MONO = "/tmp/fonts/jetbrains-mono-latin-700-normal.ttf"

# Exact ClassPulse CSS Tokens (from src/index.css)
LT_BG = (238, 241, 248)        # #EEF1F8
LT_SURF = (255, 255, 255)      # white
LT_INK = (23, 29, 48)          # #171D30
LT_MUTED = (92, 102, 128)      # calm slate
LT_BORD = (212, 220, 238)
LT_BRAND = (79, 70, 229)       # #4F46E5
LT_BRAND_2 = (55, 48, 163)     # #3730A3
LT_SUCC = (4, 120, 87)         # #047857
LT_SUCC_S = (217, 247, 234)    # #D9F7EA
LT_PEACH = (255, 234, 228)     # clay-peach
LT_MINT = (215, 244, 232)      # clay-mint
LT_LAV = (230, 225, 255)       # clay-lav
LT_SKY = (224, 237, 255)       # clay-sky
LT_BUTTER = (253, 238, 204)    # clay-butter

DK_BG = (19, 22, 38)           # #131626
DK_SURF = (30, 35, 58)
DK_INK = (243, 245, 251)       # #F3F5FB
DK_MUTED = (160, 171, 200)
DK_BORD = (56, 65, 100)
DK_BRAND = (129, 140, 248)     # #818CF8
DK_SUCC = (52, 211, 153)       # #34D399
DK_SUCC_S = (22, 60, 56)

WHITE = (255, 255, 255, 255)
INK = (15, 23, 42, 255)

_FONT_CACHE: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    k = (path, size)
    if k not in _FONT_CACHE:
        _FONT_CACHE[k] = ImageFont.truetype(path, size)
    return _FONT_CACHE[k]


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def lerp(a: float, b: float, u: float) -> float:
    return a + (b - a) * clamp01(u)


def lerp_rgb(c1: tuple, c2: tuple, u: float) -> tuple:
    u = clamp01(u)
    return tuple(int(c1[i] + (c2[i] - c1[i]) * u) for i in range(3))


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1.0 - (1.0 - x) ** 3


def ease_in_out(x: float) -> float:
    x = clamp01(x)
    return 3.0 * x * x - 2.0 * x * x * x


def ease_out_back(x: float, overshoot: float = 1.65) -> float:
    x = clamp01(x)
    c3 = overshoot + 1.0
    return 1.0 + c3 * ((x - 1.0) ** 3) + overshoot * ((x - 1.0) ** 2)


def load_cover_hi(path: Path, scale_pad: float = 1.18) -> Image.Image:
    ow, oh = int(W * scale_pad), int(H * scale_pad)
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(ow / iw, oh / ih)
    nw, nh = int(iw * sc), int(ih * sc)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0, y0 = (nw - ow) // 2, (nh - oh) // 2
    return im.crop((x0, y0, x0 + ow, y0 + oh))


# ---------------- Audio Pipeline ----------------
def tighten_wav(arr: np.ndarray, thr: float = 0.012, max_gap_s: float = 0.20, keep_gap_s: float = 0.11) -> np.ndarray:
    mono = np.abs(arr).max(axis=1)
    win = int(0.015 * SR)
    if mono.size < win * 4:
        return arr
    env = np.convolve(mono, np.ones(win, np.float32) / win, mode="same")
    active = env > thr
    if not active.any():
        return arr
    idx0 = max(0, int(np.argmax(active)) - int(0.03 * SR))
    idx1 = min(arr.shape[0], arr.shape[0] - int(np.argmax(active[::-1])) + int(0.05 * SR))
    arr = arr[idx0:idx1]
    active = active[idx0:idx1]
    max_gap, keep_gap = int(max_gap_s * SR), int(keep_gap_s * SR)
    chunks, i, n = [], 0, arr.shape[0]
    while i < n:
        if active[i]:
            j = i
            while j < n and active[j]:
                j += 1
            chunks.append(arr[i:j])
            i = j
        else:
            j = i
            while j < n and not active[j]:
                j += 1
            if j - i > max_gap:
                half = keep_gap // 2
                chunks.append(arr[i:i + half])
                chunks.append(arr[j - half:j])
            else:
                chunks.append(arr[i:j])
            i = j
    return np.concatenate(chunks, axis=0) if chunks else arr


def read_mp3(p: Path) -> np.ndarray:
    rw = TMP_DIR / (p.stem + "_raw.wav")
    subprocess.run([FFMPEG, "-y", "-v", "error", "-i", str(p), "-ar", str(SR), "-ac", "2", "-f", "wav", str(rw)], check=True)
    with wave.open(str(rw), "rb") as wf:
        return (np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0).reshape(-1, 2)


def write_wav(p: Path, arr: np.ndarray):
    pcm = np.clip(arr * 32767.0, -32767, 32767).astype(np.int16)
    with wave.open(str(p), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def stretch_wav(arr: np.ndarray, tempo: float, tag: str) -> np.ndarray:
    if abs(tempo - 1.0) < 0.005:
        return arr
    src, dst = TMP_DIR / f"{tag}_pre.wav", TMP_DIR / f"{tag}_post.wav"
    write_wav(src, arr)
    subprocess.run([FFMPEG, "-y", "-v", "error", "-i", str(src), "-af", f"atempo={tempo:.4f}", "-ar", str(SR), "-ac", "2", str(dst)], check=True)
    with wave.open(str(dst), "rb") as wf:
        return (np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0).reshape(-1, 2)


def synth_note(tl: np.ndarray, freq: float, decay: float, mode: str = "pluck") -> np.ndarray:
    m = tl >= 0
    out = np.zeros_like(tl)
    tt = tl[m]
    if tt.size == 0:
        return out
    if mode == "pluck":
        sig = np.sin(2 * math.pi * freq * tt) * 0.70 + np.sin(4 * math.pi * freq * tt) * 0.22 + np.sin(6 * math.pi * freq * tt) * 0.08
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 300))
    elif mode == "marimba":
        sig = np.sin(2 * math.pi * freq * tt) * 0.82 + np.sin(4 * math.pi * freq * tt) * 0.18 * np.exp(-tt * 9.0)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 360))
    elif mode == "chime":
        sig = np.sin(2 * math.pi * freq * tt) * 0.65 + np.sin(4 * math.pi * freq * tt) * 0.35
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 420))
    else:
        sig = np.tanh(np.sin(2 * math.pi * freq * tt) * 1.45)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 120))
    out[m] = sig * env
    return out


def add_whoosh(L, R, tc: float, dur: float, amp: float, pan_dir: int, rng):
    s, e = max(0, int((tc - dur * 0.5) * SR)), min(L.size, int((tc + dur * 0.5) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    env = np.maximum(0.0, np.sin(math.pi * u)) ** 1.65
    noise = np.convolve(rng.standard_normal(e - s).astype(np.float32), np.ones(16, np.float32) / 16, mode="same")
    sub = np.sin(2 * math.pi * (96 * np.exp(-u * 2.2) + 42) * u * dur) * np.exp(-((u - 0.5) * 4.2) ** 2) * 0.35
    sig = (noise * 2.2 + sub) * env * amp
    pl = np.linspace(0.32, 1.0, e - s, np.float32) if pan_dir > 0 else np.linspace(1.0, 0.32, e - s, np.float32)
    L[s:e] += sig * pl
    R[s:e] += sig * (1.32 - pl)


def add_tap(L, R, tc: float, freq: float = 980.0, amp: float = 0.14):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + 0.055) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    sig = np.sin(2 * math.pi * (freq * np.exp(-tt * 14) + 300) * tt) * np.exp(-tt * 65) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_chime(L, R, tc: float, amp: float = 0.10):
    for i, f in enumerate((523.25, 659.25, 783.99, 1046.5)):
        t0 = tc + i * 0.04
        s, e = max(0, int(t0 * SR)), min(L.size, int((t0 + 0.9) * SR))
        if e <= s:
            continue
        tt = np.arange(e - s, dtype=np.float32) / SR
        sig = synth_note(tt, f, 3.8, "chime") * amp
        pan = 0.72 + (i - 1.5) * 0.12
        L[s:e] += sig * pan
        R[s:e] += sig * (1.44 - pan)


def build_audio() -> tuple[Path, list[tuple[float, float]]]:
    print("[audio] Tightening 9 voice-02 clips...", flush=True)
    clips = [tighten_wav(read_mp3(AUDIO_DIR / f"v7-s{i}.mp3")) for i in range(1, 10)]
    raw_tot = sum(c.shape[0] / SR for c in clips)
    lead_in, tail_pad = 0.10, 0.45
    gaps = [0.30] * 8
    gap_tot = sum(gaps)
    avail = TARGET_DUR - lead_in - tail_pad - gap_tot
    tempo = max(0.98, min(1.10, raw_tot / avail))
    print(f"[audio] trimmed_sum={raw_tot:.3f}s avail={avail:.2f}s -> tempo={tempo:.4f}x", flush=True)

    stretched = [stretch_wav(c, tempo, f"v7s{i}") for i, c in enumerate(clips, 1)]
    resid = TARGET_DUR - lead_in - tail_pad - sum(c.shape[0] / SR for c in stretched)
    gaps_adj = [max(0.18, resid / len(gaps)) for _ in gaps]

    N = int(round(TARGET_DUR * SR))
    vo_L, vo_R = np.zeros(N, np.float32), np.zeros(N, np.float32)
    marks: list[tuple[float, float]] = []
    cur = lead_in
    for i, c in enumerate(stretched):
        d = c.shape[0] / SR
        st = int(round(cur * SR))
        en = min(N, st + c.shape[0])
        take = en - st
        vo_L[st:en] += c[:take, 0]
        vo_R[st:en] += c[:take, 1]
        marks.append((cur, cur + d))
        print(f"  S{i+1:02d}: {cur:6.3f}s -> {cur + d:6.3f}s ({d:.2f}s)", flush=True)
        if i < len(gaps_adj):
            cur += d + gaps_adj[i]

    vo_peak = max(float(np.abs(vo_L).max()), float(np.abs(vo_R).max()), 1e-4)
    vo_L *= 0.88 / vo_peak
    vo_R *= 0.88 / vo_peak

    # Upbeat, crisp Apple-product-launch groove (122 BPM bright marimba + pluck + warm kick!)
    rng = np.random.default_rng(707)
    mL, mR = np.zeros(N, np.float32), np.zeros(N, np.float32)
    bpm = 122.0
    bs_s = 60.0 / bpm
    prog = [
        (130.8, [261.6, 329.6, 392.0, 493.9]),  # Cmaj7
        (110.0, [220.0, 261.6, 329.6, 392.0]),  # Am7
        (174.6, [261.6, 349.2, 440.0, 523.2]),  # Fmaj7
        (196.0, [293.7, 392.0, 493.9, 587.3]),  # G6
    ]
    for b in range(int(TARGET_DUR / bs_s) + 1):
        tb = b * bs_s
        if tb >= TARGET_DUR:
            break
        root, chord = prog[(b // 4) % 4]
        bib = b % 4
        # Soft punchy kick
        s0, e0 = int(tb * SR), min(N, int((tb + 0.20) * SR))
        if e0 > s0:
            tt = np.arange(e0 - s0, dtype=np.float32) / SR
            ph = 2 * math.pi * np.cumsum(136 * np.exp(-tt * 28) + 46) / SR
            k = np.sin(ph) * np.exp(-tt * 14) * (0.19 if tb >= marks[1][0] else 0.16)
            mL[s0:e0] += k
            mR[s0:e0] += k
        # Subtle shaker/hat
        th = tb + bs_s * 0.5
        sh, eh = int(th * SR), min(N, int((th + 0.04) * SR))
        if eh > sh:
            ht = np.arange(eh - sh, dtype=np.float32) / SR
            hat = rng.standard_normal(eh - sh).astype(np.float32) * np.exp(-ht * 92) * 0.04
            mL[sh:eh] += hat * 0.85
            mR[sh:eh] += hat * 1.15
        # Warm bouncy bass
        if bib in (0, 2):
            sb, eb = int(tb * SR), min(N, int((tb + 0.36) * SR))
            if eb > sb:
                bt = np.arange(eb - sb, dtype=np.float32) / SR
                bs = synth_note(bt, root, 6.2, "bass") * 0.11
                mL[sb:eb] += bs
                mR[sb:eb] += bs
        # Bright marimba plucks
        for sub in range(2):
            tp = tb + sub * bs_s * 0.5
            sp, ep = int(tp * SR), min(N, int((tp + 0.28) * SR))
            if ep > sp:
                pt = np.arange(ep - sp, dtype=np.float32) / SR
                f = chord[(b * 2 + sub) % len(chord)]
                pl = synth_note(pt, f, 8.8, "marimba") * 0.056
                pan = 0.65 if sub == 0 else 1.35
                mL[sp:ep] += pl * pan * 0.72
                mR[sp:ep] += pl * (2.0 - pan) * 0.72

    vo_env = np.sqrt(vo_L * vo_L + vo_R * vo_R)
    vo_smooth = np.convolve(vo_env, np.ones(int(0.08 * SR), np.float32) / int(0.08 * SR), mode="same")
    duck = np.clip(1.0 - vo_smooth * 2.2, 0.34, 0.90)
    mL *= duck * 0.88
    mR *= duck * 0.88

    # Tactile UI taps, whooshes, spam pings, dark-mode flip click, win chimes!
    sxL, sxR = np.zeros(N, np.float32), np.zeros(N, np.float32)
    for k in range(3):
        add_tap(sxL, sxR, 0.06 + k * 0.18, 1300 + k * 150, 0.14)  # Spam chat pops
    add_whoosh(sxL, sxR, 2.75, 0.34, 0.19, 1, rng)
    add_chime(sxL, sxR, 2.85, 0.09)

    for ci in range(1, 9):
        add_whoosh(sxL, sxR, marks[ci][0] - 0.10, 0.32, 0.16, 1 if ci % 2 == 1 else -1, rng)

    # S2 Join code typing taps + JOINED chime
    for k in range(6):
        add_tap(sxL, sxR, marks[1][0] + 0.85 + k * 0.20, 1050 + k * 40, 0.08)
    add_chime(sxL, sxR, marks[1][0] + 2.80, 0.10)
    # S3 Timetable substitution pop
    add_tap(sxL, sxR, marks[2][0] + 1.80, 880, 0.14)
    add_chime(sxL, sxR, marks[2][0] + 2.20, 0.08)
    # S4 Bag Packer 3 crisp check ticks
    for k in range(3):
        add_tap(sxL, sxR, marks[3][0] + 0.9 + k * 0.95, 760 + k * 190, 0.14)
    add_chime(sxL, sxR, marks[3][0] + 3.1, 0.10)
    # S5 Quiz flip + win
    add_whoosh(sxL, sxR, marks[4][0] + 2.85, 0.28, 0.14, 1, rng)
    add_chime(sxL, sxR, marks[4][0] + 4.35, 0.10)
    # S6 Doubt/Absent pops
    add_tap(sxL, sxR, marks[5][0] + 1.4, 920, 0.12)
    add_whoosh(sxL, sxR, marks[5][0] + 2.6, 0.28, 0.14, -1, rng)
    # S7 Dark mode flip click + Digest chime
    add_tap(sxL, sxR, marks[6][0] + 0.85, 620, 0.17)
    add_chime(sxL, sxR, marks[6][0] + 2.9, 0.10)
    # S8 Squad reveal chime
    add_chime(sxL, sxR, marks[7][0] + 0.30, 0.11)

    mix = np.stack([vo_L * 1.12 + mL + sxL * 0.95, vo_R * 1.12 + mR + sxR * 0.95], axis=1)
    rms = float(np.sqrt(np.mean(mix * mix)))
    mix = np.tanh(mix / max(rms * 5.2, 1e-4))
    mix *= 0.81 / max(float(np.abs(mix).max()), 1e-4)  # Leaves headroom for AAC inter-sample peak -> ~-0.6 dB!

    mw = TMP_DIR / "v7-master-60s.wav"
    write_wav(mw, mix)
    m4a = AUDIO_DIR / "v7-master-60s.m4a"
    subprocess.run([FFMPEG, "-y", "-v", "error", "-i", str(mw), "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", str(m4a)], check=True)
    return m4a, marks


# ---------------- UI Primitives ----------------
def pill(d, cx: int, y: int, text: str, fnt, bg: tuple, fg: tuple, outline=None, px: int = 30, py: int = 12, ow: int = 3):
    tw = d.textlength(text, font=fnt)
    bb = fnt.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=fnt, fill=fg)


def draw_shadow_text(d, x: float, y: float, txt: str, fnt, fill, shadow=(0, 0, 0, 145), off: int = 4):
    d.text((x + off, y + off), txt, font=fnt, fill=shadow)
    d.text((x, y), txt, font=fnt, fill=fill)


def draw_confetti(d, cx: float, cy: float, age: float, seed: int = 77):
    if age < 0 or age > 1.3:
        return
    rng = np.random.default_rng(seed)
    cols = [(16, 185, 129), (251, 191, 36), (99, 102, 241), (255, 107, 74), (255, 255, 255)]
    for i in range(28):
        ang = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(140, 380)
        px = cx + math.cos(ang) * spd * age
        py = cy + (math.sin(ang) * spd - 130) * age + 360 * age * age
        fade = clamp01(1.0 - age / 1.3)
        sz = rng.uniform(6, 12) * (0.45 + 0.55 * fade)
        d.rounded_rectangle((px - sz, py - sz * 0.55, px + sz, py + sz * 0.55), radius=3, fill=(*cols[i % len(cols)], int(255 * fade)))


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int, shadow_c=(79, 70, 229, 150)) -> Image.Image:
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", lg.size, shadow_c), (x, y + max(5, size // 12)), lg.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(8, size // 8)))
    out = Image.alpha_composite(canvas, sh)
    out.paste(lg, (x, y), lg)
    return out


def top_scrim(tint_rgb: tuple, alpha_top: int = 190, h_end: int = 860) -> Image.Image:
    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)
    a = np.zeros(H, dtype=np.float32)
    m = yy < (h_end / H)
    a[m] = alpha_top * ((1.0 - yy[m] / (h_end / H)) ** 1.9)
    bm = yy > 0.77
    a[bm] = np.maximum(a[bm], 195 * (((yy[bm] - 0.77) / 0.23) ** 1.45))
    arr = np.zeros((H, W, 4), dtype=np.uint8)
    arr[:, :, :3] = tint_rgb
    arr[:, :, 3] = np.clip(a, 0, 255).astype(np.uint8)[:, None]
    return Image.fromarray(arr, mode="RGBA")


def draw_camera_frame(src: Image.Image, zoom: float, dx: float = 0.0, dy: float = 0.0) -> Image.Image:
    sw, sh = src.size
    cw, ch = max(200, int(W / max(0.85, zoom))), max(350, int(H / max(0.85, zoom)))
    x0 = max(0, min(sw - cw, int(sw / 2 + dx - cw / 2)))
    y0 = max(0, min(sh - ch, int(sh / 2 + dy - ch / 2)))
    return src.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.Resampling.BILINEAR)


def draw_karaoke_caption(d, t: float, caps: list):
    f_cap = font(F_PJS_8, 43)
    for s, e, lines, hi_rgb in caps:
        if not (s <= t < e):
            continue
        prog = clamp01((t - s) / max(0.20, (e - s) * 0.92))
        all_words = [w for ln in lines for w in ln.split()]
        word_idxs = [i for i, w in enumerate(all_words) if any(ch.isalnum() for ch in w)]
        if not word_idxs:
            word_idxs = [0]
        active_idx = word_idxs[min(len(word_idxs) - 1, int(prog * len(word_idxs)))]
        pop_k = ease_out_back(clamp01((t - s) / 0.16), overshoot=1.3)
        y_base = 1690 - (len(lines) * 66) // 2 + int((1.0 - min(1.0, pop_k)) * 18)
        wi = 0
        for li, ln in enumerate(lines):
            words = ln.split()
            sp_w = d.textlength(" ", font=f_cap)
            ws = [d.textlength(w, font=f_cap) for w in words]
            total_px = sum(ws) + sp_w * max(0, len(words) - 1)
            ly = y_base + li * 72
            d.rounded_rectangle(((W - total_px) / 2 - 26, ly - 8, (W + total_px) / 2 + 26, ly + 56), radius=22, fill=(10, 14, 28, 232))
            cx = (W - total_px) / 2
            for w, ww in zip(words, ws):
                if wi == active_idx:
                    d.rounded_rectangle((cx - 6, ly - 4, cx + ww + 6, ly + 50), radius=14, fill=(*hi_rgb, 255))
                    fg = (12, 16, 30, 255) if sum(hi_rgb) > 430 else WHITE
                elif wi < active_idx:
                    fg = WHITE
                else:
                    fg = (203, 213, 225, 215)
                d.text((cx, ly), w, font=f_cap, fill=fg)
                cx += ww + sp_w
                wi += 1
        break


# ---------------- Authentic Floating ClassPulse Phone Mockup ----------------
PW, PH = 696, 1180  # Crisp big mobile phone viewport (screen = PW - 28 x PH - 28)

def make_phone_shell(screen_img: Image.Image, dark_amt: float = 0.0) -> Image.Image:
    """Wrap an authentic 668x1152 ClassPulse screen in a sleek rounded titanium mobile frame with soft shadow."""
    pad = 48
    cw, ch = PW + pad * 2, PH + pad * 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    # Soft layered ambient shadow
    sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle((pad + 6, pad + 26, pad + PW + 6, pad + PH + 26), radius=76, fill=(15, 23, 42, 105 if dark_amt < 0.5 else 165))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=28))
    canvas = Image.alpha_composite(canvas, sh)

    d = ImageDraw.Draw(canvas)
    bezel = lerp_rgb((24, 28, 42), (48, 54, 78), dark_amt)
    edge = lerp_rgb((120, 128, 152), (108, 118, 158), dark_amt)
    d.rounded_rectangle((pad, pad, pad + PW, pad + PH), radius=72, fill=(*bezel, 255), outline=(*edge, 230), width=4)

    # Rounded mask for screen
    sw, sh_in = PW - 28, PH - 28
    mask = Image.new("L", (sw, sh_in), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, sw, sh_in), radius=58, fill=255)
    canvas.paste(screen_img.resize((sw, sh_in), Image.Resampling.BILINEAR), (pad + 14, pad + 14), mask)

    # Subtle speaker pill notch
    d.rounded_rectangle((cw // 2 - 58, pad + 26, cw // 2 + 58, pad + 52), radius=13, fill=(10, 12, 20, 240))
    return canvas


def draw_app_header(d, logo_sm: Image.Image, scr: Image.Image, tab_name: str, dark_u: float):
    bg_h = lerp_rgb((255, 255, 255), (26, 31, 52), dark_u)
    ink = lerp_rgb(LT_INK, DK_INK, dark_u)
    bord = lerp_rgb(LT_BORD, DK_BORD, dark_u)
    brand = lerp_rgb(LT_BRAND, DK_BRAND, dark_u)
    d.rectangle((0, 0, 668, 134), fill=(*bg_h, 255))
    d.line((0, 134, 668, 134), fill=(*bord, 255), width=2)
    scr.paste(logo_sm, (26, 62), logo_sm)
    d.text((86, 60), "ClassPulse", font=font(F_PJS_8, 30), fill=(*ink, 255))
    d.text((86, 95), "10-DEMO · Class 10 B", font=font(F_MONO, 17), fill=(*brand, 255))
    # Right tab badge
    tw = d.textlength(tab_name, font=font(F_MONO, 18))
    pill_bg = lerp_rgb(LT_LAV, (45, 42, 88), dark_u)
    d.rounded_rectangle((642 - tw - 28, 66, 642, 108), radius=21, fill=(*pill_bg, 255))
    d.text((642 - tw - 14, 77), tab_name, font=font(F_MONO, 18), fill=(*brand, 255))


def draw_bottom_nav(d, active_idx: int, dark_u: float):
    bg_n = lerp_rgb((255, 255, 255), (24, 29, 48), dark_u)
    bord = lerp_rgb(LT_BORD, DK_BORD, dark_u)
    act_c = lerp_rgb(LT_BRAND, DK_BRAND, dark_u)
    mut_c = lerp_rgb(LT_MUTED, DK_MUTED, dark_u)
    d.rectangle((0, 1058, 668, 1152), fill=(*bg_n, 255))
    d.line((0, 1058, 668, 1058), fill=(*bord, 255), width=2)
    items = ["Home", "Timetable", "Radar", "Notes", "More"]
    for i, nm in enumerate(items):
        cx = int(66 + i * 134)
        col = act_c if i == active_idx else mut_c
        if i == active_idx:
            d.rounded_rectangle((cx - 46, 1068, cx + 46, 1110), radius=18, fill=(*lerp_rgb(LT_LAV, (46, 44, 92), dark_u), 255))
        d.ellipse((cx - 9, 1080, cx + 9, 1098), fill=(*col, 255))
        tw = d.textlength(nm, font=font(F_PJS_8, 18))
        d.text((cx - tw / 2, 1114), nm, font=font(F_PJS_8, 18), fill=(*col, 255))


def build_screen(mode: str, lt: float, logo: Image.Image, dark_u: float = 0.0) -> Image.Image:
    """Render an authentic 668x1152 ClassPulse screen directly from src/index.css palette."""
    SW, SH = 668, 1152
    bg = lerp_rgb(LT_BG, DK_BG, dark_u)
    surf = lerp_rgb(LT_SURF, DK_SURF, dark_u)
    ink = lerp_rgb(LT_INK, DK_INK, dark_u)
    muted = lerp_rgb(LT_MUTED, DK_MUTED, dark_u)
    bord = lerp_rgb(LT_BORD, DK_BORD, dark_u)
    brand = lerp_rgb(LT_BRAND, DK_BRAND, dark_u)
    succ = lerp_rgb(LT_SUCC, DK_SUCC, dark_u)
    succ_s = lerp_rgb(LT_SUCC_S, DK_SUCC_S, dark_u)

    scr = Image.new("RGBA", (SW, SH), (*bg, 255))
    d = ImageDraw.Draw(scr)
    logo_sm = logo.resize((48, 48), Image.Resampling.LANCZOS)

    if mode == "join":
        draw_app_header(d, logo_sm, scr, "JOIN", dark_u)
        # Hero mini logo + headline
        lg_mid = logo.resize((128, 128), Image.Resampling.LANCZOS)
        scr.paste(lg_mid, (SW // 2 - 64, 184), lg_mid)
        t1 = "One code for your"
        t2 = "whole class."
        d.text((SW // 2 - d.textlength(t1, font=font(F_PJS_8, 44)) / 2, 336), t1, font=font(F_PJS_8, 44), fill=(*ink, 255))
        d.text((SW // 2 - d.textlength(t2, font=font(F_PJS_8, 44)) / 2, 390), t2, font=font(F_PJS_8, 44), fill=(*brand, 255))
        sub = "No phone · No password · 2 taps"
        d.text((SW // 2 - d.textlength(sub, font=font(F_MONO, 20)) / 2, 456), sub, font=font(F_MONO, 20), fill=(*muted, 255))

        # Join card
        d.rounded_rectangle((42, 514, SW - 42, 886), radius=34, fill=(*surf, 255), outline=(*bord, 255), width=3)
        d.text((78, 550), "CLASS CODE", font=font(F_MONO, 19), fill=(*muted, 255))
        code_full = "10-DEMO"
        n_chars = min(len(code_full), max(0, int((lt - 0.65) * 4.8)))
        shown = code_full[:n_chars] + ("|" if (int(lt * 4) % 2 == 0 and n_chars < len(code_full)) else "")
        d.rounded_rectangle((74, 588, SW - 74, 678), radius=24, fill=(*bg, 255), outline=(*brand, 255), width=3)
        d.text((SW // 2 - d.textlength(code_full, font=font(F_MONO, 48)) / 2, 608), shown, font=font(F_MONO, 48), fill=(*ink, 255))

        # Emoji picker row
        d.text((78, 704), "PICK AVATAR", font=font(F_MONO, 18), fill=(*muted, 255))
        tags = ["A", "B", "C", "D"]
        colors = [LT_PEACH, LT_MINT, LT_LAV, LT_SKY]
        for i, (lb, cl) in enumerate(zip(tags, colors)):
            ex = 76 + i * 134
            sel = (i == 1 and lt >= 2.0)
            d.rounded_rectangle((ex, 738, ex + 106, 796), radius=20, fill=(*cl, 255), outline=(*brand, 255) if sel else (*bord, 255), width=4 if sel else 2)
            txt_p = "PRO" if sel else lb
            d.text((ex + 53 - d.textlength(txt_p, font=font(F_PJS_8, 22)) / 2, 754), txt_p, font=font(F_PJS_8, 22), fill=(*LT_INK, 255))

        # Primary CTA button -> turns green JOINED!
        joined = lt >= 2.8
        btn_c = succ if joined else brand
        d.rounded_rectangle((74, 814, SW - 74, 868), radius=27, fill=(*btn_c, 255))
        bt = "JOINED CLASS 10-B!" if joined else "JOIN CLASS ->"
        d.text((SW // 2 - d.textlength(bt, font=font(F_PJS_8, 25)) / 2, 827), bt, font=font(F_PJS_8, 25), fill=WHITE)

        # Quick trust pill
        d.rounded_rectangle((72, 926, SW - 72, 1002), radius=26, fill=(*succ_s, 255))
        tp = "DPDP-SAFE · NO ADS · FREE FOREVER"
        d.text((SW // 2 - d.textlength(tp, font=font(F_MONO, 19)) / 2, 954), tp, font=font(F_MONO, 19), fill=(*succ, 255))
        draw_bottom_nav(d, 0, dark_u)

    elif mode == "timetable":
        draw_app_header(d, logo_sm, scr, "TIMETABLE", dark_u)
        d.text((34, 158), "Today · Monday", font=font(F_PJS_8, 34), fill=(*ink, 255))
        d.rounded_rectangle((468, 158, 636, 198), radius=20, fill=(*succ_s, 255))
        d.text((494, 169), "LIVE SYNC", font=font(F_MONO, 18), fill=(*succ, 255))

        swapped = lt >= 1.75
        rows = [
            ("08:00", "Mathematics", "Mrs. Sharma · Rm 12", LT_SKY, False),
            ("08:50", "CS Practice" if swapped else "Physics",
             "Mr. Singh · CS Lab" if swapped else "Mr. Verma · Lab 1",
             LT_PEACH if swapped else LT_MINT, swapped),
            ("09:40", "English", "Ms. Nair · Rm 12", LT_LAV, False),
            ("10:45", "Hindi", "Mr. Tiwari · Rm 12", LT_BUTTER, False),
            ("11:35", "Social Studies", "Mrs. Gupta · Rm 12", LT_MINT, False),
        ]
        for i, (tm, subj, meta, tint, is_sub) in enumerate(rows):
            ry = 226 + i * 150
            d.rounded_rectangle((32, ry, SW - 32, ry + 132), radius=30,
                                fill=(*(tint if dark_u < 0.5 else surf), 255),
                                outline=(239, 68, 68, 255) if is_sub else (*bord, 255),
                                width=5 if is_sub else 2)
            d.rounded_rectangle((54, ry + 26, 160, ry + 104), radius=20, fill=(*(surf if dark_u < 0.5 else bg), 255))
            d.text((70, ry + 51), tm, font=font(F_MONO, 22), fill=(*brand, 255))
            d.text((184, ry + 32), subj, font=font(F_PJS_8, 30), fill=(*(LT_INK if dark_u < 0.5 else ink), 255))
            d.text((184, ry + 76), meta, font=font(F_PJS_7, 22), fill=(*(LT_MUTED if dark_u < 0.5 else muted), 255))
            if is_sub:
                d.rounded_rectangle((468, ry + 18, 616, ry + 56), radius=19, fill=(220, 38, 38, 255))
                d.text((484, ry + 27), "SWAPPED!", font=font(F_MONO, 18), fill=WHITE)
        draw_bottom_nav(d, 1, dark_u)

    elif mode == "bag":
        draw_app_header(d, logo_sm, scr, "BAG PACKER", dark_u)
        d.text((34, 158), "Tomorrow’s Bag", font=font(F_PJS_8, 34), fill=(*ink, 255))
        n_done = sum(1 for dl in (0.85, 1.80, 2.75) if lt >= dl)
        d.text((34, 206), "Auto-built from Tuesday’s timetable", font=font(F_PJS_7, 22), fill=(*muted, 255))
        # Progress pill
        d.rounded_rectangle((34, 256, SW - 34, 340), radius=28, fill=(*surf, 255), outline=(*bord, 255), width=2)
        d.text((62, 274), f"{n_done}/3 ITEMS PACKED", font=font(F_MONO, 22), fill=(*(succ if n_done == 3 else brand), 255))
        d.rounded_rectangle((62, 308, SW - 62, 326), radius=9, fill=(*bg, 255))
        fw = int((SW - 124) * (n_done / 3.0))
        if fw > 0:
            d.rounded_rectangle((62, 308, 62 + max(18, fw), 326), radius=9, fill=(*(succ if n_done == 3 else brand), 255))

        items = [
            ("Lab coat + Practical file", "Switched to Physics Lab", 0.85, LT_PEACH),
            ("Ray Diagram worksheet", "Due tomorrow · 8:00 AM", 1.80, LT_MINT),
            ("Geometry box + Maths book", "Period 3 · Room 12", 2.75, LT_LAV),
        ]
        for i, (title, sub, dl, tint) in enumerate(items):
            done = lt >= dl
            ry = 376 + i * 168
            d.rounded_rectangle((34, ry, SW - 34, ry + 144), radius=30,
                                fill=(*((succ_s if done else tint) if dark_u < 0.5 else surf), 255),
                                outline=(*succ, 255) if done else (*bord, 255), width=4 if done else 2)
            # Checkbox
            bx, by = 66, ry + 46
            d.rounded_rectangle((bx, by, bx + 52, by + 52), radius=16,
                                fill=(*(succ if done else surf), 255),
                                outline=(*(succ if done else brand), 255), width=4)
            if done:
                d.line((bx + 13, by + 27, bx + 23, by + 37, bx + 40, by + 16), fill=WHITE, width=6, joint="curve")
            d.text((144, ry + 36), title, font=font(F_PJS_8, 28), fill=(*(LT_INK if dark_u < 0.5 else ink), 255))
            d.text((144, ry + 82), sub, font=font(F_PJS_7, 22), fill=(*(succ if done else LT_MUTED), 255))
        if n_done == 3:
            d.rounded_rectangle((110, 902, SW - 110, 976), radius=37, fill=(*succ, 255))
            okt = "BAG READY · 0 FORGOTTEN!"
            d.text((SW // 2 - d.textlength(okt, font=font(F_MONO, 22)) / 2, 928), okt, font=font(F_MONO, 22), fill=WHITE)
        draw_bottom_nav(d, 0, dark_u)

    elif mode == "radar":
        draw_app_header(d, logo_sm, scr, "RADAR", dark_u)
        d.text((34, 158), "7-Day Crunch Meter", font=font(F_PJS_8, 34), fill=(*ink, 255))
        d.rounded_rectangle((32, 222, SW - 32, 540), radius=32, fill=(*surf, 255), outline=(*bord, 255), width=2)
        week = [("Mon", 28, (59, 130, 246)), ("Tue", 18, (16, 185, 129)), ("Wed", 54, (245, 158, 11)),
                ("Thu", 92, (239, 68, 68)), ("Fri", 34, (59, 130, 246)), ("Sat", 16, (16, 185, 129)), ("Sun", 20, (16, 185, 129))]
        p = ease_out_cubic(clamp01(lt / 1.4))
        for i, (day, val, col) in enumerate(week):
            bx = 58 + i * 82
            d.rounded_rectangle((bx, 266, bx + 54, 474), radius=27, fill=(*bg, 255))
            bh = int(196 * (val / 100.0) * p)
            if bh > 10:
                d.rounded_rectangle((bx + 6, 468 - bh, bx + 48, 468), radius=21, fill=(*col, 255))
            d.text((bx + 6, 488), day, font=font(F_PJS_8, 20), fill=(*muted, 255))
        d.text((34, 576), "Due Soon", font=font(F_PJS_8, 28), fill=(*ink, 255))
        due = [
            ("Pre-Board Lab File", "Physics & Chem · Fri 8 AM", LT_PEACH, "HEAVY"),
            ("Ray Diagram Worksheet", "Physics · Tomorrow", LT_BUTTER, "DUE"),
            ("Trigonometry Ex 8.4", "Maths · Q1–Q5 Proofs", LT_MINT, "READY"),
        ]
        for i, (t1, t2, tint, badge) in enumerate(due):
            ry = 626 + i * 134
            d.rounded_rectangle((32, ry, SW - 32, ry + 114), radius=28, fill=(*tint, 255), outline=(*bord, 255), width=2)
            d.text((62, ry + 24), t1, font=font(F_PJS_8, 27), fill=(*LT_INK, 255))
            d.text((62, ry + 66), t2, font=font(F_PJS_7, 21), fill=(*LT_MUTED, 255))
            d.rounded_rectangle((508, ry + 34, 610, ry + 78), radius=22, fill=(*(LT_BRAND if i == 2 else (220, 38, 38)), 255))
            d.text((559 - d.textlength(badge, font=font(F_MONO, 17)) / 2, ry + 47), badge, font=font(F_MONO, 17), fill=WHITE)
        draw_bottom_nav(d, 2, dark_u)

    elif mode == "quiz":
        draw_app_header(d, logo_sm, scr, "PDF -> QUIZ", dark_u)
        d.rounded_rectangle((34, 166, SW - 34, 290), radius=30, fill=(*LT_LAV, 255), outline=(*brand, 255), width=3)
        d.text((66, 192), "NOTE: Ohm's Law & Circuits", font=font(F_PJS_8, 26), fill=(*LT_INK, 255))
        d.text((66, 236), "Converted to 10 MCQs · 0 Upload", font=font(F_MONO, 19), fill=(*brand, 255))

        d.rounded_rectangle((34, 326, SW - 34, 796), radius=34, fill=(*surf, 255), outline=(*bord, 255), width=3)
        d.text((66, 360), "ELECTRICITY QUICK CHECK", font=font(F_MONO, 20), fill=(*brand, 255))
        d.text((66, 412), "According to Ohm's Law,", font=font(F_PJS_8, 32), fill=(*ink, 255))
        d.text((66, 458), "Voltage V equals?", font=font(F_PJS_8, 34), fill=(*brand, 255))
        hit = lt >= 1.35
        opts = [("A", "I / R"), ("B", "I × R"), ("C", "R / I")]
        for i, (cd, lb) in enumerate(opts):
            oy = 532 + i * 82
            hi = (i == 1 and hit)
            d.rounded_rectangle((66, oy, SW - 66, oy + 66), radius=20,
                                fill=(*succ, 255) if hi else (*bg, 255),
                                outline=(*succ, 255) if hi else (*bord, 255), width=3)
            d.text((94, oy + 17), f"{cd}.  {lb}", font=font(F_PJS_8, 27), fill=WHITE if hi else (*ink, 255))
        # 3D Flashcard teaser below
        d.rounded_rectangle((34, 832, SW - 34, 1004), radius=30, fill=(*LT_BUTTER, 255), outline=(245, 158, 11, 255), width=3)
        d.text((66, 862), "3D FLASHCARD + BUS AUDIO", font=font(F_MONO, 19), fill=(180, 83, 9, 255))
        d.text((66, 908), "Series: R_eq = R1 + R2 + R3", font=font(F_PJS_8, 28), fill=(*LT_INK, 255))
        d.text((66, 952), "Tap to hear while travelling!", font=font(F_PJS_7, 21), fill=(*LT_MUTED, 255))
        draw_bottom_nav(d, 3, dark_u)

    elif mode == "doubt":
        draw_app_header(d, logo_sm, scr, "SAFE HUB", dark_u)
        # Anonymous Doubt Box
        d.rounded_rectangle((34, 166, SW - 34, 540), radius=34, fill=(*surf, 255), outline=(*brand, 255), width=3)
        d.rounded_rectangle((64, 198, 396, 238), radius=20, fill=(*succ_s, 255))
        d.text((84, 208), "ANON TO PEERS · MODERATED", font=font(F_MONO, 17), fill=(*succ, 255))
        d.text((64, 264), "Class Doubt Box", font=font(F_PJS_8, 34), fill=(*ink, 255))
        d.rounded_rectangle((64, 326, SW - 64, 428), radius=24, fill=(*bg, 255), outline=(*bord, 255), width=2)
        d.text((88, 348), '"Concave mirror mein u & v', font=font(F_PJS_7, 24), fill=(*ink, 255))
        d.text((88, 382), 'minus kab lete hain?"', font=font(F_PJS_7, 24), fill=(*ink, 255))
        d.text((64, 456), "Hidden from classmates · Teacher replied", font=font(F_PJS_7, 21), fill=(*succ, 255))
        tx_chk = 64 + int(d.textlength("Hidden from classmates · Teacher replied", font=font(F_PJS_7, 21))) + 10
        d.ellipse((tx_chk, 454, tx_chk + 26, 480), fill=(*succ, 255))
        d.line((tx_chk + 6, 467, tx_chk + 11, 472, tx_chk + 20, 461), fill=WHITE, width=3)

        # Absent Catch-Up Drawer!
        if lt >= 2.0:
            sk = ease_out_back(clamp01((lt - 2.0) / 0.32), overshoot=1.5)
            dy_off = int((1.0 - min(1.0, sk)) * 80)
            ry = 584 + dy_off
            d.rounded_rectangle((34, ry, SW - 34, ry + 412), radius=36, fill=(*lerp_rgb(LT_MINT, (22, 54, 52), dark_u), 255), outline=(*succ, 255), width=4)
            d.text((66, ry + 34), "I WAS ABSENT · 1-TAP CATCH-UP", font=font(F_MONO, 19), fill=(*succ, 255))
            d.text((66, ry + 78), "Missed yesterday? Sorted.", font=font(F_PJS_8, 31), fill=(*ink, 255))
            for k, txt in enumerate(["Ray Diagram Worksheet (Due Fri)", "Ohm's Law Revision Note", "Winter Timing Assembly Notice"]):
                iy = ry + 148 + k * 76
                d.rounded_rectangle((64, iy, SW - 64, iy + 60), radius=18, fill=(*surf, 255))
                d.ellipse((86, iy + 16, 114, iy + 44), fill=(*succ, 255))
                d.line((93, iy + 30, 98, iy + 36, 107, iy + 24), fill=WHITE, width=3)
                d.text((130, iy + 16), txt, font=font(F_PJS_7, 22), fill=(*ink, 255))
        draw_bottom_nav(d, 4, dark_u)

    else:  # "digest" (Dark/Light toggle + WhatsApp Digest!)
        draw_app_header(d, logo_sm, scr, "DIGEST", dark_u)
        # Giant interactive Theme Toggle pill
        d.rounded_rectangle((34, 166, SW - 34, 286), radius=32, fill=(*surf, 255), outline=(*bord, 255), width=3)
        d.text((68, 196), "Theme Mode", font=font(F_PJS_8, 28), fill=(*ink, 255))
        d.text((68, 236), "Dark Mode: ON" if dark_u > 0.5 else "Light Mode: ON", font=font(F_MONO, 19), fill=(*brand, 255))
        # Toggle switch
        tx0, ty0, tx1, ty1 = 486, 198, 608, 258
        d.rounded_rectangle((tx0, ty0, tx1, ty1), radius=30, fill=(*brand, 255) if dark_u > 0.5 else (*bord, 255))
        kx = int(lerp(tx0 + 30, tx1 - 30, dark_u))
        d.ellipse((kx - 23, ty0 + 7, kx + 23, ty0 + 53), fill=WHITE)

        # WhatsApp Digest preview card
        d.rounded_rectangle((34, 326, SW - 34, 886), radius=34, fill=(*surf, 255), outline=(*succ, 255), width=4)
        d.rounded_rectangle((64, 360, 344, 404), radius=22, fill=(*succ, 255))
        d.text((88, 372), "WHATSAPP DIGEST", font=font(F_MONO, 19), fill=WHITE)
        lines = [
            ("Class 10-B · Tomorrow", F_PJS_8, 28, ink),
            ("--------------------------------", F_MONO, 18, bord),
            ("1. Physics -> CS Lab (Mr. Singh)", F_PJS_7, 23, ink),
            ("2. Bag: Lab coat + Geom box", F_PJS_7, 23, ink),
            ("3. Due Fri: Lab File signed", F_PJS_7, 23, ink),
            ("4. Note: Ohm's Law quick quiz", F_PJS_7, 23, ink),
            ("--------------------------------", F_MONO, 18, bord),
            ("Join code: 10-DEMO (Free!)", F_MONO, 21, succ),
        ]
        ly = 442
        for txt, fp, sz, col in lines:
            d.text((68, ly), txt, font=font(fp, sz), fill=(*col, 255))
            ly += 52
        d.rounded_rectangle((66, 922, SW - 66, 996), radius=37, fill=(*succ, 255))
        bt = "COPY & SEND TO CLASS GROUP"
        d.text((SW // 2 - d.textlength(bt, font=font(F_MONO, 22)) / 2, 947), bt, font=font(F_MONO, 22), fill=WHITE)
        draw_bottom_nav(d, 4, dark_u)

    return scr


# ---------------- Main Renderer ----------------
def render():
    master_m4a, marks = build_audio()
    cuts = [marks[i][0] for i in range(1, 9)]

    def split2(si: int, l1, c1, l2, c2, frac=0.5):
        a, b = marks[si]
        m = a + (b - a) * frac
        return [(a, m, l1, c1), (m, b + 0.14, l2, c2)]

    caps = []
    caps += split2(0, ["WhatsApp pe 400 messages?", "Homework kho jaata hai!"], (248, 113, 113),
                   ["Dekho humari class ka", "real app — ClassPulse!"], (129, 140, 248), 0.56)
    caps += split2(1, ["Na phone, na password!", "Bas 6-letter class code,"], (52, 211, 153),
                   ["emoji chuno — 2 tap mein", "poori class se jud jaao!"], (251, 191, 36), 0.52)
    caps += split2(2, ["Live timetable mein koi", "period ya teacher change?"], (56, 189, 248),
                   ["Ek update — sabke phone", "pe TURANT sync!"], (52, 211, 153), 0.52)
    caps += split2(3, ["Smart Bag Packer kal ke", "periods khud padhta hai —"], (251, 191, 36),
                   ["Lab coat, worksheet,", "kuch nahi chhootta!"], (52, 211, 153), 0.54)
    caps += split2(4, ["Radar batata hai kaun sa", "din HEAVY hai —"], (248, 113, 113),
                   ["PDF daalo, MCQ quiz aur", "3D flashcards READY!"], (129, 140, 248), 0.46)
    caps += split2(5, ["Absent? 1 tap mein", "missed notes le lo!"], (52, 211, 153),
                   ["Doubt Box mein bina naam", "dikhaye sawaal poocho!"], (129, 140, 248), 0.50)
    caps += split2(6, ["Ek tap mein silky", "Dark Mode ON karo —"], (129, 140, 248),
                   ["aur WhatsApp Digest se", "group mein share karo!"], (52, 211, 153), 0.50)
    caps += split2(7, ["Zero ads, zero trackers,", "DPDP-safe & FREE!"], (52, 211, 153),
                   ["Web + Android APK —", "Code: 10-DEMO try karo!"], (251, 191, 36), 0.54)
    caps += split2(8, ["CR ko bhejo & comment", "APP — link bhejunga!"], (251, 191, 36),
                   ["Warna phir group mein", "puchte rehna…"], (248, 113, 113), 0.55)

    imgs = [load_cover_hi(IMG_DIR / n) for n in (
        "v7-01-chaos-chat.jpg",
        "v7-02-clay-desk-light.jpg",
        "v7-03-clay-desk-dark.jpg",
        "v7-04-happy-squad.jpg",
    )]
    logo = Image.open(LOGO_PATH).convert("RGBA")
    scrim_hook = top_scrim((10, 12, 36), 210, 960)
    scrim_squad = top_scrim((20, 14, 48), 200, 960)

    out_mp4 = OUT_DIR / "classpulse-60s-v7-app-tour.mp4"
    total_frames = int(round(TARGET_DUR * FPS))
    print(f"[render] {total_frames} frames -> {out_mp4}", flush=True)

    ff = subprocess.Popen(
        [FFMPEG, "-y", "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", str(master_m4a),
         "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", "-c:a", "copy", "-shortest", str(out_mp4)],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    qa_ts = [
        0.9,
        marks[1][0] + 3.0,
        marks[2][0] + 2.6,
        marks[3][0] + 3.4,
        marks[4][0] + 1.6,
        marks[4][0] + 4.8,
        marks[5][0] + 3.2,
        marks[6][0] + 2.2,
        marks[7][0] + 2.5,
        marks[8][0] + 1.8,
    ]
    qa_map = {min(total_frames - 1, int(round(x * FPS))): i for i, x in enumerate(qa_ts)}
    qa_thumbs: list[Image.Image | None] = [None] * len(qa_ts)

    for fi in range(total_frames):
        t = fi / FPS
        bi = 8
        for idx in range(9):
            nxt = cuts[idx] if idx < 8 else TARGET_DUR + 1.0
            if t < nxt:
                bi = idx
                break
        t0 = marks[bi][0] if bi > 0 else 0.0
        t1 = cuts[bi] if bi < 8 else TARGET_DUR
        lt = t - t0
        u = clamp01(lt / max(0.25, t1 - t0))

        # Select scene studio & dark_u
        if bi == 0:
            if t < 2.8:
                # HOOK: Chaos chat -> zero logo!
                cz = ease_out_cubic(clamp01(t / 0.45))
                bg = draw_camera_frame(imgs[0], 1.15 - 0.11 * cz, 0, -14)
                base = Image.alpha_composite(bg.convert("RGBA"), scrim_hook)
                d = ImageDraw.Draw(base)
                pill(d, W // 2, 92, "EVERY INDIAN CLASS GROUP", font(F_MONO, 25), bg=(220, 38, 38, 250), fg=WHITE, px=32, py=12)
                h = "400+ MESSAGES."
                draw_shadow_text(d, (W - d.textlength(h, font=font(F_PJS_8, 76))) / 2, 186, h, font(F_PJS_8, 76), (251, 191, 36, 255))
                bubbles = [
                    ("kal homework kya tha??", 0.15, 304, 88),
                    ("notes pdf send kr de bro", 0.55, 424, 188),
                    ("teacher change hua kya??", 0.95, 544, 108),
                ]
                for txt, dl, by, bx in bubbles:
                    if t >= dl:
                        sk = ease_out_back(clamp01((t - dl) / 0.22), overshoot=1.8)
                        yy = by + int((1.0 - min(1.0, sk)) * 30)
                        bw = int(d.textlength(txt, font=font(F_PJS_8, 34)) + 68)
                        d.rounded_rectangle((bx, yy, bx + bw, yy + 84), radius=28, fill=(15, 23, 42, 240), outline=(248, 113, 113, 240), width=4)
                        d.text((bx + 34, yy + 22), txt, font=font(F_PJS_8, 34), fill=WHITE)
            else:
                # Reveal ClassPulse phone studio!
                bg = draw_camera_frame(imgs[1], 1.04 + 0.03 * u)
                base = bg.convert("RGBA")
                d = ImageDraw.Draw(base)
                pill(d, W // 2, 74, "MEET YOUR CLASS DESK", font(F_MONO, 24), bg=(79, 70, 229, 250), fg=WHITE, px=32, py=11)
                scr = build_screen("join", 0.0, logo, 0.0)
                ph = make_phone_shell(scr, 0.0)
                k = ease_out_back(clamp01((t - 2.8) / 0.38), overshoot=1.45)
                py_off = int((1.0 - min(1.0, k)) * 180)
                base.alpha_composite(ph, ((W - ph.width) // 2, 210 + py_off))
                d = ImageDraw.Draw(base)

        elif bi in (1, 2, 3, 4, 5, 6):
            # Floating authentic ClassPulse mobile interface walkthrough!
            if bi == 1:
                hdr, sub_h, mode, dark_u, bg_i = "STEP 01  •  2-TAP JOIN", "No phone · No password · 10-DEMO", "join", 0.0, 1
            elif bi == 2:
                hdr, sub_h, mode, dark_u, bg_i = "LIVE TIMETABLE", "One update syncs for everyone", "timetable", 0.0, 1
            elif bi == 3:
                hdr, sub_h, mode, dark_u, bg_i = "SMART BAG PACKER", "Auto-built from tomorrow's periods", "bag", 0.0, 1
            elif bi == 4:
                if lt < 2.85:
                    hdr, sub_h, mode, dark_u, bg_i = "DEADLINE RADAR", "See heavy exam weeks early", "radar", 0.0, 1
                else:
                    hdr, sub_h, mode, dark_u, bg_i = "PDF -> MCQ QUIZ", "0 upload · 3D cards + bus audio", "quiz", 0.0, 1
            elif bi == 5:
                hdr, sub_h, mode, dark_u, bg_i = "SAFE DOUBT + ABSENT", "Hidden names · 1-tap catch-up", "doubt", 1.0, 2
            else:
                dark_u = ease_in_out(clamp01((lt - 0.55) / 0.65))
                hdr, sub_h, mode = "DARK MODE + DIGEST", "Copy tomorrow's plan to WhatsApp", "digest"
                bg_i = 2 if dark_u > 0.5 else 1

            bg = draw_camera_frame(imgs[bg_i], 1.03 + 0.03 * math.sin(u * math.pi))
            base = bg.convert("RGBA")
            d = ImageDraw.Draw(base)
            # Header tag above phone (zero overlap!)
            tag_bg = (79, 70, 229, 250) if dark_u < 0.5 else (129, 140, 248, 250)
            pill(d, W // 2, 74, hdr, font(F_MONO, 24), bg=tag_bg, fg=WHITE, px=32, py=11)
            sub_col = (23, 29, 48, 235) if dark_u < 0.5 else (226, 232, 240, 240)
            d.text((W // 2 - d.textlength(sub_h, font=font(F_PJS_8, 34)) / 2, 148), sub_h, font=font(F_PJS_8, 34), fill=sub_col)

            # Build screen + crisp spring float
            lt_scr = (lt - 2.85) if (bi == 4 and lt >= 2.85) else lt
            scr = build_screen(mode, lt_scr, logo, dark_u)
            ph = make_phone_shell(scr, dark_u)
            bob = int(7 * math.sin(t * 2.6))
            ent = ease_out_back(clamp01(lt / 0.30), overshoot=1.3)
            sx = int((1.0 - min(1.0, ent)) * (95 if bi % 2 == 1 else -95))
            base.alpha_composite(ph, ((W - ph.width) // 2 + sx, 226 + bob))
            d = ImageDraw.Draw(base)
            if bi == 4 and lt >= 4.25:
                draw_confetti(d, W // 2, 820, lt - 4.25, seed=81)

        else:
            # S8 & S9: Sunset Happy Squad + Trust Proof + Live Class Testing + Loop Bridge!
            loop_u = clamp01((t - (TARGET_DUR - 0.85)) / 0.85) if bi == 8 else 0.0
            bg = draw_camera_frame(imgs[3], 1.06 - 0.03 * u + 0.12 * (loop_u ** 2.2), 0, -14)
            if t > TARGET_DUR - 0.35:
                bg = ImageEnhance.Brightness(bg).enhance(1.0 + 0.42 * ((t - (TARGET_DUR - 0.35)) / 0.35))
            base = Image.alpha_composite(bg.convert("RGBA"), scrim_squad)
            d = ImageDraw.Draw(base)

            lg_sz = int(196 * (1.0 + 0.03 * math.sin(t * 4.4)))
            cy_lg = 186
            for ri, rr in enumerate((132, 166)):
                a0 = int(math.degrees(t * (1.8 if ri == 0 else -1.3)))
                d.arc((W // 2 - rr, cy_lg - rr, W // 2 + rr, cy_lg + rr), start=a0, end=a0 + 115,
                      fill=(251, 191, 36, 195) if ri == 0 else (52, 211, 153, 180), width=5)
            base = paste_logo(base, logo, W // 2, cy_lg, lg_sz)
            d = ImageDraw.Draw(base)
            bt = "ClassPulse"
            draw_shadow_text(d, (W - d.textlength(bt, font=font(F_PJS_8, 76))) / 2, 316, bt, font(F_PJS_8, 76), WHITE)

            if bi == 7:
                pill(d, W // 2, 424, "FREE  •  WEB + ANDROID APK", font(F_MONO, 26),
                     bg=(15, 23, 42, 240), fg=(167, 243, 208, 255), outline=(52, 211, 153, 235), px=34, py=12)
                pill(d, W // 2, 514, "DPDP-SAFE · NO ADS · NO TRACKERS", font(F_MONO, 23),
                     bg=(16, 185, 129, 248), fg=WHITE, outline=WHITE, px=30, py=11)
                pill(d, W // 2, 602, "LIVE DEMO CODE: 10-DEMO", font(F_PJS_8, 34),
                     bg=(251, 191, 36, 250), fg=INK, px=36, py=12)
            else:
                pill(d, W // 2, 426, "TRY CODE: 10-DEMO  (FREE)", font(F_MONO, 28),
                     bg=(15, 23, 42, 244), fg=(167, 243, 208, 255), outline=(52, 211, 153, 240), px=36, py=13)
                bp = int(6 * math.sin(t * 7.0))
                d.rounded_rectangle((74, 540 + bp, 516, 628 + bp), radius=44, fill=(251, 191, 36, 252), outline=WHITE, width=4)
                c1t = 'COMMENT "APP"'
                d.text((295 - d.textlength(c1t, font=font(F_MONO, 25)) / 2, 571 + bp), c1t, font=font(F_MONO, 25), fill=INK)
                d.rounded_rectangle((564, 540 - bp, 1006, 628 - bp), radius=44, fill=(79, 70, 229, 252), outline=WHITE, width=4)
                c2t = "SEND TO YOUR CR"
                d.text((785 - d.textlength(c2t, font=font(F_MONO, 24)) / 2, 571 - bp), c2t, font=font(F_MONO, 24), fill=WHITE)
                ft = "classpulse-blond.vercel.app"
                d.text(((W - d.textlength(ft, font=font(F_MONO, 22))) / 2, 1834), ft, font=font(F_MONO, 22), fill=(226, 232, 240, 225))

        # ZERO top progress bar!
        draw_karaoke_caption(d, t, caps)
        rgb = base.convert("RGB")
        if fi in qa_map:
            qa_thumbs[qa_map[fi]] = rgb.resize((220, 391), Image.Resampling.LANCZOS)
        ff.stdin.write(rgb.tobytes())
        if fi % 300 == 0 or fi == total_frames - 1:
            print(f"  frame {fi + 1}/{total_frames} ({t:5.1f}s)", flush=True)

    ff.stdin.close()
    if ff.wait() != 0:
        raise RuntimeError("ffmpeg failed")

    tw, th = 220, 391
    sheet = Image.new("RGB", (tw * 5 + 36, th * 2 + 68), (10, 12, 22))
    sd = ImageDraw.Draw(sheet)
    labels = ["S1 Chaos Hook", "S2 2-Tap Join", "S3 Timetable", "S4 Bag Packer", "S5 Radar",
              "S5b PDF->Quiz", "S6 Doubt+Absent", "S7 Dark+Digest", "S8 Trust Proof", "S9 CTA Loop"]
    for i, im in enumerate(qa_thumbs):
        if im is None:
            continue
        r, c = divmod(i, 5)
        x, y = 6 + c * (tw + 6), 26 + r * (th + 30)
        sheet.paste(im, (x, y))
        sd.text((x + 4, y - 20), labels[i], font=font(F_MONO, 15), fill=(226, 232, 240))
    sp = ROOT / "contact-sheet-v7-2x5.jpg"
    sheet.save(sp, quality=92)
    print(f"DONE! MP4 -> {out_mp4} ({out_mp4.stat().st_size / 1e6:.2f} MB) | SHEET -> {sp}", flush=True)


if __name__ == "__main__":
    render()
