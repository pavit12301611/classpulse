#!/usr/bin/env python3
"""
ClassPulse v6 — "11:45 PM: Galat Syllabus!" (Midnight Thriller Retention Edition)
100% brand-new tension-filled story & script with the exact v5 animation craft,
pacing, zero-overlap safe-zone layout, zero top progress bar, and seamless loop.

Specs: 1080x1920, 30fps, exact 60.000s, H.264 yuv420p +faststart, AAC 48kHz stereo.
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
TMP_DIR = Path("/tmp/v6-midnight-tmp")
OUT_DIR.mkdir(parents=True, exist_ok=True)
TMP_DIR.mkdir(parents=True, exist_ok=True)

FFMPEG = "/tmp/reel-tools/node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
FFPROBE = "/tmp/reel-tools/node_modules/@ffprobe-installer/linux-x64/ffprobe"
LOGO_PATH = Path("/home/user/classpulse/public/logo-mark.png")

W, H, FPS, SR = 1080, 1920, 30, 48000
TARGET_DUR = 60.00

F_PJS_8 = "/tmp/fonts/plus-jakarta-sans-latin-800-normal.ttf"
F_MONO = "/tmp/fonts/jetbrains-mono-latin-700-normal.ttf"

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


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1.0 - (1.0 - x) ** 3


def ease_in_out(x: float) -> float:
    x = clamp01(x)
    return 3.0 * x * x - 2.0 * x * x * x


def ease_out_back(x: float, overshoot: float = 1.8) -> float:
    x = clamp01(x)
    c3 = overshoot + 1.0
    return 1.0 + c3 * ((x - 1.0) ** 3) + overshoot * ((x - 1.0) ** 2)


def load_cover_hi(path: Path, scale_pad: float = 1.24) -> Image.Image:
    ow, oh = int(W * scale_pad), int(H * scale_pad)
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(ow / iw, oh / ih)
    nw, nh = int(iw * sc), int(ih * sc)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0, y0 = (nw - ow) // 2, (nh - oh) // 2
    return im.crop((x0, y0, x0 + ow, y0 + oh))


# ---------------- Smart Voice Silence Tightener ----------------
def tighten_wav(arr: np.ndarray, thr: float = 0.012, max_gap_s: float = 0.19, keep_gap_s: float = 0.10) -> np.ndarray:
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

    max_gap = int(max_gap_s * SR)
    keep_gap = int(keep_gap_s * SR)
    chunks = []
    n = arr.shape[0]
    i = 0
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
            span = j - i
            if span > max_gap:
                half = keep_gap // 2
                chunks.append(arr[i:i + half])
                chunks.append(arr[j - half:j])
            else:
                chunks.append(arr[i:j])
            i = j
    return np.concatenate(chunks, axis=0) if chunks else arr


def read_mp3_to_stereo_f32(p: Path) -> np.ndarray:
    raw_wav = TMP_DIR / (p.stem + "_raw.wav")
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(p), "-ar", str(SR), "-ac", "2", "-f", "wav", str(raw_wav)],
        check=True,
    )
    with wave.open(str(raw_wav), "rb") as wf:
        data = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return data.reshape(-1, 2)


def write_stereo_wav(p: Path, arr: np.ndarray):
    pcm = np.clip(arr * 32767.0, -32767, 32767).astype(np.int16)
    with wave.open(str(p), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def time_stretch_wav(arr: np.ndarray, tempo: float, tag: str) -> np.ndarray:
    if abs(tempo - 1.0) < 0.005:
        return arr
    src = TMP_DIR / f"{tag}_pre.wav"
    dst = TMP_DIR / f"{tag}_post.wav"
    write_stereo_wav(src, arr)
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(src), "-af", f"atempo={tempo:.4f}", "-ar", str(SR), "-ac", "2", str(dst)],
        check=True,
    )
    with wave.open(str(dst), "rb") as wf:
        data = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return data.reshape(-1, 2)


# ---------------- Thriller Audio Engine (132 BPM Dark Pulse -> Sunrise Win!) ----------------
def synth_note(tl: np.ndarray, freq: float, decay: float, mode: str = "pluck") -> np.ndarray:
    m = tl >= 0
    out = np.zeros_like(tl)
    tt = tl[m]
    if tt.size == 0:
        return out
    if mode == "pluck":
        sig = np.sin(2 * math.pi * freq * tt) * 0.65 + np.sin(4 * math.pi * freq * tt) * 0.25 + np.sin(6 * math.pi * freq * tt) * 0.10
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 300))
    elif mode == "bass":
        sig = np.tanh((np.sin(2 * math.pi * freq * tt) * 0.85 + np.sin(4 * math.pi * freq * tt) * 0.40) * 1.65)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 150))
    elif mode == "chime":
        sig = np.sin(2 * math.pi * freq * tt) * 0.65 + np.sin(4 * math.pi * freq * tt) * 0.25 + np.sin(6 * math.pi * freq * tt) * 0.10
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 420))
    else:
        sig = np.sin(2 * math.pi * freq * tt)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 220))
    out[m] = sig * env
    return out


def add_boom(L, R, tc: float, amp: float = 0.30, dur: float = 0.44):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    ph = 2 * math.pi * np.cumsum(138 * np.exp(-tt * 9.0) + 36) / SR
    sig = np.tanh(np.sin(ph) * 1.55) * np.exp(-tt * 5.8) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_heartbeat(L, R, tc: float, amp: float = 0.24):
    # Classic tense lub-dub!
    for off, f0, a in ((0.0, 92.0, amp), (0.16, 74.0, amp * 0.72)):
        s, e = max(0, int((tc + off) * SR)), min(L.size, int((tc + off + 0.14) * SR))
        if e <= s:
            continue
        tt = np.arange(e - s, dtype=np.float32) / SR
        ph = 2 * math.pi * np.cumsum(f0 * np.exp(-tt * 14.0) + 32.0) / SR
        sig = np.sin(ph) * np.exp(-tt * 20.0) * a
        L[s:e] += sig
        R[s:e] += sig


def add_msg_ping(L, R, tc: float, amp: float = 0.18):
    # Crisp double-tone phone message ping + low buzz vibe
    for off, f, a in ((0.0, 1046.5, amp), (0.085, 1396.9, amp * 1.08)):
        s, e = max(0, int((tc + off) * SR)), min(L.size, int((tc + off + 0.22) * SR))
        if e <= s:
            continue
        tt = np.arange(e - s, dtype=np.float32) / SR
        sig = (np.sin(2 * math.pi * f * tt) * 0.78 + np.sin(4 * math.pi * f * tt) * 0.22) * np.exp(-tt * 16.0) * a
        L[s:e] += sig * 0.92
        R[s:e] += sig * 1.08


def add_busy_beep(L, R, tc: float, amp: float = 0.12, dur: float = 0.15):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    sig = (np.sin(2 * math.pi * 480 * tt) * 0.55 + np.sin(2 * math.pi * 620 * tt) * 0.45)
    env = np.minimum(1.0, tt / 0.008) * np.minimum(1.0, (dur - tt) / 0.012)
    L[s:e] += sig * env * amp
    R[s:e] += sig * env * amp


def add_whoosh(L, R, tc: float, dur: float, amp: float, pan_dir: int, rng):
    s, e = max(0, int((tc - dur * 0.52) * SR)), min(L.size, int((tc + dur * 0.48) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    env = np.maximum(0.0, np.sin(math.pi * u)) ** 1.65
    noise = rng.standard_normal(e - s).astype(np.float32)
    smooth = np.convolve(noise, np.ones(14, np.float32) / 14, mode="same")
    sub = np.sin(2 * math.pi * (108 * np.exp(-u * 2.5) + 40) * u * dur) * np.exp(-((u - 0.5) * 4.2) ** 2) * 0.45
    sig = (smooth * 2.5 + sub) * env * amp
    pl = np.linspace(0.32, 1.0, e - s, np.float32) if pan_dir > 0 else np.linspace(1.0, 0.32, e - s, np.float32)
    L[s:e] += sig * pl
    R[s:e] += sig * (1.32 - pl)


def add_pop(L, R, tc: float, f0: float, f1: float, amp: float, dur: float = 0.085):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    u = tt / dur
    ph = 2 * math.pi * np.cumsum(f0 + (f1 - f0) * (1 - (1 - u) ** 2)) / SR
    sig = np.sin(ph) * np.exp(-tt * 34) * (1 - np.exp(-tt * 700)) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_scratch(L, R, tc: float, amp: float = 0.17, dur: float = 0.25):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    f = 940 * np.exp(-u * 3.8) + 92 + 175 * np.sin(u * 28.0) * (1 - u)
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = np.tanh(np.sin(ph) * 2.1) * np.exp(-u * 2.2) * amp
    L[s:e] += sig
    R[s:e] += sig * 0.92


def add_buzzer(L, R, tc: float, amp: float = 0.19, dur: float = 0.28):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    sig = (np.sign(np.sin(2 * math.pi * 155 * tt)) * 0.45 + np.sin(2 * math.pi * 142 * tt) * 0.55)
    sig = np.convolve(sig, np.ones(10, np.float32) / 10, mode="same")
    env = np.minimum(1.0, tt / 0.01) * np.exp(-tt * 6.0)
    L[s:e] += sig * env * amp
    R[s:e] += sig * env * amp


def add_win_chord(L, R, tc: float, amp: float = 0.12):
    for idx, freq in enumerate((523.25, 659.25, 783.99, 1046.50, 1174.66)):
        t0 = tc + idx * 0.045
        s, e = max(0, int(t0 * SR)), min(L.size, int((t0 + 1.0) * SR))
        if e <= s:
            continue
        tt = np.arange(e - s, dtype=np.float32) / SR
        sig = synth_note(tt, freq, 3.6, "chime") * amp
        pan = 0.72 + (idx - 2) * 0.10
        L[s:e] += sig * pan
        R[s:e] += sig * (1.44 - pan)


def add_riser(L, R, t0: float, dur: float, amp: float = 0.11):
    s, e = max(0, int(t0 * SR)), min(L.size, int((t0 + dur) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    f = 210 * (6.5 ** u)
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = (np.sin(ph) * 0.55 + np.sin(ph * 1.5) * 0.25) * (u ** 2.2) * (1 - np.exp(-(1 - u) * 35)) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_tick(L, R, tc: float, freq: float = 1950.0, amp: float = 0.14):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + 0.04) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    sig = np.sin(2 * math.pi * freq * tt) * np.exp(-tt * 115) * amp
    L[s:e] += sig
    R[s:e] += sig


def build_audio() -> tuple[Path, list[tuple[float, float]]]:
    print("[audio] Loading & tightening 10 voice-02 thriller clips...", flush=True)
    clips = [tighten_wav(read_mp3_to_stereo_f32(AUDIO_DIR / f"v6-s{i}.mp3")) for i in range(1, 11)]
    raw_durs = [c.shape[0] / SR for c in clips]
    raw_tot = sum(raw_durs)

    lead_in = 0.10
    tail_pad = 0.48
    gaps = [0.22, 0.22, 0.22, 0.24, 0.26, 0.28, 0.22, 0.24, 0.20]
    gap_tot = sum(gaps)
    avail = TARGET_DUR - lead_in - tail_pad - gap_tot
    tempo = max(1.00, min(1.16, raw_tot / avail))
    print(f"[audio] trimmed_sum={raw_tot:.3f}s gaps={gap_tot:.2f}s avail={avail:.2f}s -> tempo={tempo:.4f}x", flush=True)

    stretched = [time_stretch_wav(c, tempo, f"s{i}") for i, c in enumerate(clips, 1)]
    s_durs = [c.shape[0] / SR for c in stretched]
    resid = TARGET_DUR - lead_in - tail_pad - sum(s_durs)
    gap_scale = resid / gap_tot if resid > 0.9 else 1.0
    gaps_adj = [max(0.14, g * gap_scale) for g in gaps]

    N = int(round(TARGET_DUR * SR))
    vo_L = np.zeros(N, dtype=np.float32)
    vo_R = np.zeros(N, dtype=np.float32)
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

    # ---- 132 BPM Dark Thriller Synth Pulse -> Euphoric Major Sunrise at S09 ----
    rng = np.random.default_rng(606)
    mL = np.zeros(N, dtype=np.float32)
    mR = np.zeros(N, dtype=np.float32)
    bpm = 132.0
    beat_s = 60.0 / bpm
    prog_dark = [(82.4, [164.8, 196.0, 246.9]), (65.4, [130.8, 164.8, 196.0]),
                 (73.4, [146.8, 174.6, 220.0]), (98.0, [196.0, 246.9, 293.7])]
    prog_win = [(130.8, [261.6, 329.6, 392.0]), (146.8, [293.7, 369.9, 440.0]),
                (164.8, [329.6, 415.3, 493.9]), (196.0, [392.0, 493.9, 587.3])]

    s8_t = marks[8][0]
    s4_t = marks[3][0]
    for b in range(int(TARGET_DUR / beat_s) + 1):
        tb = b * beat_s
        if tb >= TARGET_DUR:
            break
        bar_idx = (b // 4) % 4
        bib = b % 4
        root, chord = (prog_win if tb >= s8_t else prog_dark)[bar_idx]

        # Driving kick (taut in dark opening, bigger after survival mode S04!)
        s0, e0 = int(tb * SR), min(N, int((tb + 0.21) * SR))
        if e0 > s0:
            tt = np.arange(e0 - s0, dtype=np.float32) / SR
            ph = 2 * math.pi * np.cumsum(148 * np.exp(-tt * 30) + 44) / SR
            ka = 0.24 if tb >= s4_t else 0.18
            kick = np.sin(ph) * np.exp(-tt * 14.5) * ka
            mL[s0:e0] += kick
            mR[s0:e0] += kick

        # Offbeat hi-hat
        th = tb + beat_s * 0.5
        sh, eh = int(th * SR), min(N, int((th + 0.04) * SR))
        if eh > sh:
            ht = np.arange(eh - sh, dtype=np.float32) / SR
            hat = rng.standard_normal(eh - sh).astype(np.float32) * np.exp(-ht * 90) * 0.048
            mL[sh:eh] += hat * 0.85
            mR[sh:eh] += hat * 1.15

        # Tense pulsing sub bass on every beat in dark mode
        if bib in (0, 2) or (tb < s8_t and bib == 3):
            sb, eb = int(tb * SR), min(N, int((tb + 0.34) * SR))
            if eb > sb:
                bt = np.arange(eb - sb, dtype=np.float32) / SR
                bs = synth_note(bt, root, 7.2, "bass") * 0.14
                mL[sb:eb] += bs
                mR[sb:eb] += bs

        # Suspenseful 8th-note arp
        for sub in range(2):
            tp = tb + sub * beat_s * 0.5
            sp, ep = int(tp * SR), min(N, int((tp + 0.26) * SR))
            if ep > sp:
                pt = np.arange(ep - sp, dtype=np.float32) / SR
                mult = 2.0 if tb >= s8_t else 1.5
                freq = chord[(b * 2 + sub) % len(chord)] * mult
                plk = synth_note(pt, freq, 10.5, "pluck") * (0.058 if tb >= s4_t else 0.046)
                pan = 0.65 if sub == 0 else 1.35
                mL[sp:ep] += plk * pan * 0.72
                mR[sp:ep] += plk * (2.0 - pan) * 0.72

    vo_env = np.sqrt(vo_L * vo_L + vo_R * vo_R)
    win = int(0.08 * SR)
    vo_smooth = np.convolve(vo_env, np.ones(win, np.float32) / win, mode="same")
    duck = np.clip(1.0 - vo_smooth * 2.25, 0.32, 0.90)
    mL *= duck * 0.86
    mR *= duck * 0.86

    # ---- High-Tension Synced Thriller SFX ----
    sxL = np.zeros(N, dtype=np.float32)
    sxR = np.zeros(N, dtype=np.float32)

    # Frame 0: Phone notification ping + sub boom + heartbeat!!
    add_msg_ping(sxL, sxR, 0.04, amp=0.22)
    add_boom(sxL, sxR, 0.06, amp=0.32, dur=0.45)
    add_heartbeat(sxL, sxR, 1.15, amp=0.26)
    add_heartbeat(sxL, sxR, 2.00, amp=0.28)
    add_heartbeat(sxL, sxR, 2.85, amp=0.24)

    # Scene cut directional whooshes
    for ci in range(1, 10):
        add_whoosh(sxL, sxR, marks[ci][0] - 0.10, 0.32, 0.18, 1 if ci % 2 == 1 else -1, rng)

    # S02: 3 failed friend phone-call busy beeps!
    for k in range(3):
        add_busy_beep(sxL, sxR, marks[1][0] + 0.55 + k * 0.72, amp=0.13, dur=0.16)

    # S03: Threat stat slams + heartbeat
    for k in range(3):
        add_pop(sxL, sxR, marks[2][0] + 0.25 + k * 0.38, 160, 420, 0.13)
    add_heartbeat(sxL, sxR, marks[2][0] + 2.4, amp=0.24)

    # S04: Record-scratch + survival spark rise!
    add_scratch(sxL, sxR, marks[3][0] + 0.12, amp=0.18)
    add_riser(sxL, sxR, marks[3][0] + 1.2, 2.2, amp=0.09)

    # S05: PDF lightning scan -> trap questions chord!
    add_riser(sxL, sxR, marks[4][0] + 0.2, 3.0, amp=0.10)
    add_win_chord(sxL, sxR, marks[4][0] + 3.25, amp=0.085)

    # S06/S07: Boiling beaker tension ticks + "7 bola na? TRAP THA!" buzzer + "< 7" win!
    for k in range(5):
        add_tick(sxL, sxR, marks[5][0] + 2.2 + k * 0.65, 1780 + k * 120, 0.12)
    add_tick(sxL, sxR, marks[6][0] + 0.05, 2250, 0.16)
    add_tick(sxL, sxR, marks[6][0] + 0.52, 2400, 0.16)
    add_tick(sxL, sxR, marks[6][0] + 0.98, 2550, 0.18)
    add_buzzer(sxL, sxR, marks[6][0] + 2.00, amp=0.20, dur=0.28)
    add_boom(sxL, sxR, marks[6][0] + 3.05, amp=0.26, dur=0.36)
    add_win_chord(sxL, sxR, marks[6][0] + 3.08, amp=0.13)

    # S08: Midnight clutch completion chime
    add_riser(sxL, sxR, marks[7][0] + 0.8, 2.4, amp=0.08)
    add_win_chord(sxL, sxR, marks[7][0] + 3.3, amp=0.095)

    # S09: Morning gate sync pops
    for k in range(3):
        add_pop(sxL, sxR, marks[8][0] + 0.5 + k * 0.45, 520 + k * 110, 980 + k * 110, 0.10)

    # S10: Loop riser + phone ping tease right at the seam!
    add_riser(sxL, sxR, TARGET_DUR - 0.85, 0.78, amp=0.12)

    mix_L = vo_L * 1.15 + mL * 1.05 + sxL * 1.00
    mix_R = vo_R * 1.15 + mR * 1.05 + sxR * 1.00
    mix = np.stack([mix_L, mix_R], axis=1)
    # Soft-clip rogue transient spikes -> normalize cleanly to -1.3 dB peak, punchy phone loudness!
    rms = float(np.sqrt(np.mean(mix * mix)))
    mix = np.tanh(mix / max(rms * 5.2, 1e-4))
    mix *= 0.87 / max(float(np.abs(mix).max()), 1e-4)

    master_wav = TMP_DIR / "v6-master-60s.wav"
    write_stereo_wav(master_wav, mix)
    master_m4a = AUDIO_DIR / "v6-master-60s.m4a"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(master_wav),
         "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", str(master_m4a)],
        check=True,
    )
    print(f"[audio] Master saved -> {master_m4a}", flush=True)
    return master_m4a, marks


# ---------------- Drawing Helpers ----------------
def pill(d, cx: int, y: int, text: str, fnt, bg: tuple, fg: tuple, outline=None, px: int = 34, py: int = 13, ow: int = 3):
    tw = d.textlength(text, font=fnt)
    bb = fnt.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=fnt, fill=fg)


def draw_particles(d, t: float, seed: int, count: int, col_rgb: tuple,
                   y_min: int = 60, y_max: int = 720, speed: float = 34.0, r_max: int = 8):
    rng = np.random.default_rng(seed)
    xs = rng.uniform(45, W - 45, count)
    ys = rng.uniform(y_min, y_max, count)
    rs = rng.uniform(3.0, r_max, count)
    ps = rng.uniform(0, 6.28, count)
    for i in range(count):
        yy = y_min + ((ys[i] - y_min - t * speed * (0.6 + 0.6 * (i % 3) / 2)) % (y_max - y_min))
        xx = xs[i] + math.sin(t * 1.9 + ps[i]) * 22
        al = int(85 + 125 * (0.5 + 0.5 * math.sin(t * 3.4 + ps[i])))
        rr = rs[i]
        d.ellipse((xx - rr, yy - rr, xx + rr, yy + rr), fill=(*col_rgb, al))


def draw_ecg(d, x0: int, y_mid: int, width: int, t: float, bpm: float, col: tuple):
    pts = []
    period = max(2.2, 60.0 / bpm * 4.2)
    for i in range(0, width, 6):
        ph = ((i / 140.0) - t * (bpm / 45.0)) % 1.0
        dy = 0.0
        if 0.42 < ph < 0.46:
            dy = -16.0
        elif 0.46 <= ph < 0.50:
            dy = 56.0
        elif 0.50 <= ph < 0.55:
            dy = -72.0
        elif 0.55 <= ph < 0.60:
            dy = 22.0
        elif 0.72 < ph < 0.80:
            dy = -18.0 * math.sin((ph - 0.72) / 0.08 * math.pi)
        pts.append((x0 + i, y_mid + dy))
    if len(pts) > 1:
        d.line(pts, fill=col, width=6, joint="curve")


def draw_confetti(d, cx: float, cy: float, age: float, seed: int = 77):
    if age < 0 or age > 1.35:
        return
    rng = np.random.default_rng(seed)
    cols = [(16, 185, 129), (251, 191, 36), (56, 189, 248), (255, 107, 74), (255, 255, 255)]
    for i in range(30):
        ang = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(160, 440)
        px = cx + math.cos(ang) * spd * age
        py = cy + (math.sin(ang) * spd - 150) * age + 420 * age * age
        fade = clamp01(1.0 - age / 1.35)
        sz = rng.uniform(7, 14) * (0.45 + 0.55 * fade)
        d.rounded_rectangle((px - sz, py - sz * 0.55, px + sz, py + sz * 0.55),
                            radius=3, fill=(*cols[i % len(cols)], int(255 * fade)))


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int, shadow_c) -> Image.Image:
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", lg.size, shadow_c), (x, y + max(6, size // 12)), lg.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(10, size // 7)))
    out = Image.alpha_composite(canvas, sh)
    out.paste(lg, (x, y), lg)
    return out


def top_scrim(tint_rgb: tuple, alpha_top: int = 200, h_end: int = 980) -> Image.Image:
    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)
    a = np.zeros(H, dtype=np.float32)
    m = yy < (h_end / H)
    u = yy[m] / (h_end / H)
    a[m] = alpha_top * ((1.0 - u) ** 1.9)
    bm = yy > 0.76
    bu = (yy[bm] - 0.76) / 0.24
    a[bm] = np.maximum(a[bm], 195 * (bu ** 1.45))
    arr = np.zeros((H, W, 4), dtype=np.uint8)
    arr[:, :, 0] = tint_rgb[0]
    arr[:, :, 1] = tint_rgb[1]
    arr[:, :, 2] = tint_rgb[2]
    arr[:, :, 3] = np.clip(a, 0, 255).astype(np.uint8)[:, None]
    return Image.fromarray(arr, mode="RGBA")


def draw_camera_frame(src: Image.Image, zoom: float, dx_px: float, dy_px: float, angle_deg: float = 0.0) -> Image.Image:
    sw, sh = src.size
    rot = src.rotate(angle_deg, resample=Image.Resampling.BILINEAR, expand=False) if abs(angle_deg) > 0.05 else src
    cw = max(200, int(W / max(0.85, zoom)))
    ch = max(350, int(H / max(0.85, zoom)))
    cx = sw / 2 + dx_px
    cy = sh / 2 + dy_px
    x0 = max(0, min(sw - cw, int(cx - cw / 2)))
    y0 = max(0, min(sh - ch, int(cy - ch / 2)))
    return rot.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.Resampling.BILINEAR)


def apply_whip_blur(im: Image.Image, strength: float, vertical: bool = False) -> Image.Image:
    if strength < 0.02:
        return im
    shift = int(28 * strength)
    if shift < 2:
        return im
    arr = np.asarray(im, dtype=np.float32)
    acc = arr * 0.40
    axis = 0 if vertical else 1
    for k, wt in ((-2, 0.12), (-1, 0.18), (1, 0.18), (2, 0.12)):
        acc += np.roll(arr, k * shift // 2, axis=axis) * wt
    return Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8), mode="RGB")


def draw_karaoke_caption(d, t: float, caps: list):
    f_cap = font(F_PJS_8, 43)
    for s, e, lines, hi_rgb in caps:
        if not (s <= t < e):
            continue
        prog = clamp01((t - s) / max(0.20, (e - s) * 0.92))
        all_words = [w for ln in lines for w in ln.split()]
        active_idx = min(max(1, len(all_words)) - 1, int(prog * max(1, len(all_words))))
        pop_k = ease_out_back(clamp01((t - s) / 0.16), overshoot=1.35)
        y_base = 1660 - (len(lines) * 68) // 2 + int((1.0 - min(1.0, pop_k)) * 20)
        wi = 0
        for li, ln in enumerate(lines):
            words = ln.split()
            sp_w = d.textlength(" ", font=f_cap)
            ws = [d.textlength(w, font=f_cap) for w in words]
            total_px = sum(ws) + sp_w * max(0, len(words) - 1)
            ly = y_base + li * 74
            d.rounded_rectangle(((W - total_px) / 2 - 26, ly - 9, (W + total_px) / 2 + 26, ly + 57),
                                radius=22, fill=(8, 12, 26, 230))
            cx = (W - total_px) / 2
            for w, ww in zip(words, ws):
                if wi == active_idx:
                    d.rounded_rectangle((cx - 8, ly - 4, cx + ww + 8, ly + 51), radius=14, fill=(*hi_rgb, 255))
                    fg = (12, 16, 30, 255) if sum(hi_rgb) > 430 else WHITE
                elif wi < active_idx:
                    fg = WHITE
                else:
                    fg = (203, 213, 225, 215)
                d.text((cx, ly), w, font=f_cap, fill=fg)
                cx += ww + sp_w
                wi += 1
        break


def draw_shadow_text(d, x: float, y: float, txt: str, fnt, fill, shadow=(0, 0, 0, 165), off: int = 5):
    d.text((x + off, y + off), txt, font=fnt, fill=shadow)
    d.text((x, y), txt, font=fnt, fill=fill)


# ---------------- Main Renderer ----------------
def render():
    master_m4a, marks = build_audio()
    cuts = [marks[i][0] for i in range(1, 10)]

    def split2(si: int, l1: list[str], c1: tuple, l2: list[str], c2: tuple, frac: float = 0.50):
        a, b = marks[si]
        m = a + (b - a) * frac
        return [(a, m, l1, c1), (m, b + 0.14, l2, c2)]

    caps = []
    caps += split2(0, ["Raat ke 11:45 PM.", "Phone baja — CH-9?!"], (248, 113, 113),
                   ["Mera dil wahin", "ruk gaya!"], (251, 191, 36), 0.58)
    caps += split2(1, ["Subah 8 baje paper.", "3 doston ko call —"], (248, 113, 113),
                   ["SAB OFF! Woh chapter", "dekha tak nahi tha!"], (255, 107, 74), 0.50)
    caps += split2(2, ["30 pages, 12 formulas,", "aur ZERO sleep!"], (251, 191, 36),
                   ["Ek second laga —", "kal seedha skip kar doon."], (248, 113, 113), 0.48)
    caps += split2(3, ["Phir ek CRAZY idea!", "Ratne ka time nahi tha —"], (52, 211, 153),
                   ["Sirf wahi padho jo", "paper mein phasta hai!"], (251, 191, 36), 0.50)
    caps += split2(4, ["Group se PDF uthayi,", "No login • No upload!"], (255, 107, 74),
                   ["10 sec mein 15 TRAP", "questions saamne!"], (52, 211, 153), 0.52)
    caps += split2(5, ["Ek KILLER sawaal:", "80°C garam paani —"], (56, 189, 248),
                   ["pH kya hoga? <7,", "=7, ya >7?"], (251, 191, 36), 0.48)
    caps += split2(6, ["3… 2… 1…", "7 bola na? TRAP THA!"], (248, 113, 113),
                   ["Answer: 7 SE KAM!", "Heat = ionization up!"], (52, 211, 153), 0.48)
    caps += split2(7, ["12:10 AM tak har galat", "sawaal AUTO REPEAT!"], (129, 140, 248),
                   ["Zero weakness bachi.", "Heartbeat normal!"], (52, 211, 153), 0.52)
    caps += split2(8, ["Agli subah zero tension:", "Room 204 • Datesheet!"], (56, 189, 248),
                   ["ClassPulse — FREE!", "Demo Code: 10-DEMO"], (129, 140, 248), 0.50)
    caps += split2(9, ["Late padhne wale dost", "ko abhi bhejo!"], (251, 191, 36),
                   ["Warna agli baar uske", "saath bhi hoga…"], (248, 113, 113), 0.50)

    img_names = [
        "v6-01-midnight-ping.jpg",
        "v6-02-dead-calls.jpg",
        "v6-03-wall-of-notes.jpg",
        "v6-04-survival-spark.jpg",
        "v6-05-pdf-lightning.jpg",
        "v6-06-hot-beaker.jpg",
        "v6-07-midnight-clutch.jpg",
        "v6-08-morning-gate.jpg",
        "v6-09-hero-exit.jpg",
    ]
    imgs = [load_cover_hi(IMG_DIR / nm) for nm in img_names]
    logo = Image.open(LOGO_PATH).convert("RGBA")

    scrims = {
        0: top_scrim((8, 8, 28), 220, 980),
        1: top_scrim((10, 18, 42), 215, 980),
        2: top_scrim((22, 12, 34), 215, 960),
        3: top_scrim((8, 34, 42), 205, 980),
        4: top_scrim((56, 18, 46), 205, 960),
        5: top_scrim((8, 22, 62), 220, 980),
        6: top_scrim((8, 38, 42), 210, 980),
        7: top_scrim((12, 42, 74), 190, 980),
        8: top_scrim((24, 14, 48), 200, 960),
    }

    out_mp4 = OUT_DIR / "classpulse-60s-v6-midnight-twist.mp4"
    total_frames = int(round(TARGET_DUR * FPS))
    print(f"[render] {total_frames} frames @ {FPS}fps -> {out_mp4}", flush=True)

    ff = subprocess.Popen(
        [
            FFMPEG, "-y", "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
            "-i", "-", "-i", str(master_m4a),
            "-c:v", "libx264", "-preset", "fast", "-crf", "20",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-c:a", "copy", "-shortest", str(out_mp4),
        ],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    qa_ts = [
        0.90,
        marks[1][0] + 3.2,
        marks[2][0] + 2.8,
        marks[3][0] + 2.9,
        marks[4][0] + 3.8,
        marks[5][0] + 3.0,
        marks[6][0] + 3.6,
        marks[7][0] + 3.8,
        marks[8][0] + 3.2,
        marks[9][0] + 1.8,
    ]
    qa_map = {min(total_frames - 1, int(round(x * FPS))): i for i, x in enumerate(qa_ts)}
    qa_thumbs: list[Image.Image | None] = [None] * len(qa_ts)

    f_clk = font(F_MONO, 76)
    f_big = font(F_PJS_8, 70)
    f_tag = font(F_MONO, 25)
    f_btn = font(F_MONO, 24)

    for fi in range(total_frames):
        t = fi / FPS
        bi = 9
        for idx in range(10):
            nxt = cuts[idx] if idx < 9 else TARGET_DUR + 1.0
            if t < nxt:
                bi = idx
                break
        t0 = marks[bi][0] if bi > 0 else 0.0
        t1 = cuts[bi] if bi < 9 else TARGET_DUR
        u = clamp01((t - t0) / max(0.25, t1 - t0))

        # Scene image mapping (100% unique hero image per scene!)
        img_map = [0, 1, 2, 3, 4, 5, 5, 6, 7, 8]
        img_idx = img_map[bi]

        # Higgsfield-inspired Camera Controls (max 2 moves/shot)
        zoom, dx, dy, ang = 1.04, 0.0, 0.0, 0.0
        whip_blur = 0.0
        whip_vert = False

        if bi == 0:
            # Crash Zoom In + Phone Buzz Shake!
            cz = ease_out_cubic(clamp01(t / 0.40))
            zoom = 1.18 - 0.14 * cz + 0.03 * u
            shk = math.exp(-t * 9.0) + 0.7 * math.exp(-abs(t - 0.85) * 14.0)
            dx = math.sin(t * 74.0) * 14.0 * shk
            dy = math.cos(t * 58.0) * 10.0 * shk - 16
        elif bi == 1:
            # Anxious Dutch Angle + slow creep in
            zoom = 1.04 + 0.06 * u
            ang = -1.6 + 0.7 * math.sin(t * 2.1)
            dy = -12
        elif bi == 2:
            # Looming slow push toward stack of books
            zoom = 1.03 + 0.08 * ease_in_out(u)
            ang = 1.2
            dy = -10
        elif bi == 3:
            # Sharp Whip + Fierce Dolly In
            lt = t - t0
            zoom = 1.05 + 0.08 * ease_out_cubic(clamp01(lt / 2.6))
            whip_blur = max(0.0, 1.0 - lt / 0.16)
            dy = -14
        elif bi == 4:
            # Speed Ramp Push on lightning PDF blast
            zoom = 1.03 + 0.08 * (u ** 1.6)
            dy = -12 + 10 * math.sin(u * math.pi)
        elif bi == 5:
            # Handheld tension over steaming beaker
            zoom = 1.05 + 0.03 * u
            dx = math.sin(t * 5.0) * 6.0
            dy = math.cos(t * 4.2) * 5.0 - 10
        elif bi == 6:
            # Crash zoom on TRAP buzzer & emerald answer!
            lt = t - t0
            s_buzz = math.exp(-abs(lt - 2.00) * 14.0)
            s_win = math.exp(-abs(lt - 3.05) * 10.0)
            zoom = 1.06 + 0.06 * ease_out_cubic(clamp01(lt / 3.2)) + 0.05 * s_win
            dx = math.sin(t * 84.0) * 15.0 * s_buzz
            dy = math.cos(t * 62.0) * 8.0 * s_buzz - 12
        elif bi == 7:
            # Calm Dolly Out as heartbeat normalizes!
            zoom = 1.10 - 0.06 * ease_in_out(u)
            dy = -14
        elif bi == 8:
            # Whip Pan Up morning sunrise gate
            zoom = 1.04 + 0.04 * u
            whip_vert = True
            whip_blur = max(0.0, 1.0 - (t - t0) / 0.18)
            dy = -10
        else:
            # Sunrise victory + accelerating loop bridge back into midnight ping!
            loop_u = clamp01((t - (TARGET_DUR - 0.85)) / 0.85)
            zoom = 1.04 + 0.14 * (loop_u ** 2.2)
            dy = -14

        for ct in cuts:
            dist = abs(t - ct)
            if dist < 0.14:
                whip_blur = max(whip_blur, 1.0 - dist / 0.14)

        bg = draw_camera_frame(imgs[img_idx], zoom, dx, dy, ang)
        if whip_blur > 0.05:
            bg = apply_whip_blur(bg, whip_blur, vertical=whip_vert)

        # Punch flash on key impacts
        flash = 0.0
        if t < 0.11:
            flash = 0.30 * (1.0 - t / 0.11)
        if bi == 6 and 3.02 <= t - t0 <= 3.32:
            flash = max(flash, 0.30 * (1.0 - (t - t0 - 3.02) / 0.30))
        if t > TARGET_DUR - 0.35:
            flash = max(flash, 0.44 * ((t - (TARGET_DUR - 0.35)) / 0.35))
        if flash > 0.01:
            bg = ImageEnhance.Brightness(bg).enhance(1.0 + flash)

        base = Image.alpha_composite(bg.convert("RGBA"), scrims[img_idx])
        d = ImageDraw.Draw(base)

        # ================= SCENE-BY-SCENE THRILLER UI (STRICTLY TOP CLEAN ZONE!) =================
        if bi == 0:
            # 11:45 PM Midnight Ping Hook (NO LOGO!)
            pill(d, W // 2, 86, "11:45 PM  •  URGENT ALERT", f_tag,
                 bg=(220, 38, 38, 252), fg=WHITE, outline=(254, 202, 202, 235), px=32, py=11)
            ck = "11:45 PM"
            draw_shadow_text(d, (W - d.textlength(ck, font=f_clk)) / 2, 168, ck, f_clk, (251, 191, 36, 255))
            # Dark WhatsApp-style bomb notification slams in at 0.35s!
            if t >= 0.25:
                sk = ease_out_back(clamp01((t - 0.25) / 0.25), overshoot=2.0)
                ny = int(288 - (1.0 - min(1.0, sk)) * 55)
                d.rounded_rectangle((74, ny, W - 74, ny + 188), radius=34,
                                    fill=(15, 23, 42, 246), outline=(248, 113, 113, 255), width=5)
                d.ellipse((110, ny + 30, 146, ny + 66), fill=(16, 185, 129, 255))
                d.text((164, ny + 31), "CLASS GROUP  •  JUST NOW", font=font(F_MONO, 22), fill=(110, 231, 183, 255))
                d.text((112, ny + 84), '"Bhai, Chapter 9 bhi', font=font(F_PJS_8, 42), fill=WHITE)
                d.text((112, ny + 132), 'syllabus mein hai!"', font=font(F_PJS_8, 42), fill=(252, 165, 165, 255))
            # Live racing ECG heartbeat line!
            draw_ecg(d, 90, 566, W - 180, t, 142.0, (248, 113, 113, 235))
            pill(d, W // 2, 622, "HEART RATE: 142 BPM", font(F_MONO, 23),
                 bg=(15, 23, 42, 235), fg=(252, 165, 165, 255), px=28, py=9)

        elif bi == 1:
            # 3 Failed Friend Calls!
            pill(d, W // 2, 92, "SUBAH 8:00 AM EXAM  •  0 BACKUP", f_tag,
                 bg=(239, 68, 68, 250), fg=WHITE, px=30, py=11)
            calls = [
                ("ARJUN (TOPPER)", "SWITCHED OFF", 0.35),
                ("ROHAN", "NO ANSWER", 1.05),
                ("KABIR (CR)", "BUSY / OFFLINE", 1.75),
            ]
            for ci, (name, st, dl) in enumerate(calls):
                if t < t0 + dl:
                    continue
                sk = ease_out_back(clamp01((t - t0 - dl) / 0.25), overshoot=1.7)
                ry = 196 + ci * 136 + int((1.0 - min(1.0, sk)) * 35)
                d.rounded_rectangle((74, ry, W - 74, ry + 112), radius=28,
                                    fill=(15, 23, 42, 240), outline=(248, 113, 113, 235), width=4)
                d.ellipse((110, ry + 36, 152, ry + 78), fill=(220, 38, 38, 255))
                d.text((124, ry + 41), "X", font=font(F_PJS_8, 28), fill=WHITE)
                d.text((178, ry + 34), name, font=font(F_PJS_8, 34), fill=WHITE)
                stw = d.textlength(st, font=font(F_MONO, 21))
                d.rounded_rectangle((W - 104 - stw - 28, ry + 34, W - 104, ry + 78), radius=22,
                                    fill=(239, 68, 68, 255))
                d.text((W - 104 - stw - 14, ry + 44), st, font=font(F_MONO, 21), fill=WHITE)
            if t >= t0 + 2.5:
                pill(d, W // 2, 622, "CH-9: NEVER EVEN OPENED!", font(F_PJS_8, 32),
                     bg=(251, 191, 36, 250), fg=INK, px=34, py=11)

        elif bi == 2:
            # 30 Pages | 12 Formulas | 0 Sleep!
            pill(d, W // 2, 98, "IMPOSSIBLE ODDS?", f_tag,
                 bg=(15, 23, 42, 242), fg=(254, 240, 138, 255), outline=(251, 191, 36, 225), px=34, py=12)
            stats = [("30", "PAGES", (248, 113, 113), 0.15), ("12", "FORMULAS", (251, 191, 36), 0.55), ("0", "SLEEP", (148, 163, 184), 0.95)]
            bw, bx = 290, 74
            for num, lbl, col, dl in stats:
                if t >= t0 + dl:
                    sk = ease_out_back(clamp01((t - t0 - dl) / 0.25), overshoot=1.8)
                    yy = 214 - int((1.0 - min(1.0, sk)) * 45)
                    d.rounded_rectangle((bx, yy, bx + bw, yy + 214), radius=32,
                                        fill=(15, 23, 42, 240), outline=(*col, 255), width=5)
                    d.text((bx + bw / 2 - d.textlength(num, font=font(F_MONO, 84)) / 2, yy + 32),
                           num, font=font(F_MONO, 84), fill=(*col, 255))
                    d.text((bx + bw / 2 - d.textlength(lbl, font=font(F_MONO, 24)) / 2, yy + 144),
                           lbl, font=font(F_MONO, 24), fill=WHITE)
                bx += bw + 31
            if t >= t0 + 1.8:
                pulse = 230 + int(25 * math.sin(t * 14.0))
                d.rounded_rectangle((128, 496, W - 128, 608), radius=30,
                                    fill=(220, 38, 38, pulse), outline=WHITE, width=5)
                tx = "SKIP TOMORROW'S EXAM?!"
                d.text(((W - d.textlength(tx, font=font(F_PJS_8, 42))) / 2, 526),
                       tx, font=font(F_PJS_8, 42), fill=WHITE)

        elif bi == 3:
            # Thriller Turnaround: Survival Mode ON!
            draw_particles(d, t, 41, 18, (251, 191, 36), 60, 720, 34, 8)
            pill(d, W // 2, 98, "PLOT TWIST  •  SURVIVAL MODE", f_tag,
                 bg=(16, 185, 129, 252), fg=WHITE, outline=WHITE, px=34, py=12)
            # Old plan crossed out
            d.rounded_rectangle((74, 214, W - 74, 348), radius=30,
                                fill=(15, 23, 42, 238), outline=(248, 113, 113, 220), width=4)
            t_old = "X  Full chapter ratna  (6 hrs)"
            d.text(((W - d.textlength(t_old, font=font(F_PJS_8, 40))) / 2, 256),
                   t_old, font=font(F_PJS_8, 40), fill=(252, 165, 165, 255))
            # Survival move pops bright!
            if t >= t0 + 0.9:
                sk = ease_out_back(clamp01((t - t0 - 0.9) / 0.28), overshoot=1.8)
                yy = 388 + int((1.0 - min(1.0, sk)) * 40)
                d.rounded_rectangle((74, yy, W - 74, yy + 158), radius=34,
                                    fill=(16, 185, 129, 250), outline=WHITE, width=5)
                t_new = "SIRF HIGH-TRAP QUESTIONS!"
                d.text(((W - d.textlength(t_new, font=font(F_PJS_8, 44))) / 2, yy + 32),
                       t_new, font=font(F_PJS_8, 44), fill=WHITE)
                t_sub = "20 MINUTES  •  ZERO FLUFF"
                d.text(((W - d.textlength(t_sub, font=font(F_MONO, 24))) / 2, yy + 98),
                       t_sub, font=font(F_MONO, 24), fill=(236, 253, 245, 255))

        elif bi == 4:
            # PDF Drop -> 15 Trap Questions!
            lu = clamp01((t - t0) / 3.2)
            pages = int(lu * 30)
            qs = int(lu * 15)
            pill(d, W // 2, 98, "NO LOGIN  •  NO UPLOAD", f_tag,
                 bg=(255, 255, 255, 248), fg=(217, 70, 239, 255), outline=(255, 107, 74, 245), px=34, py=12)
            cx0, cy0, cx1, cy1 = 70, 196, W - 70, 520
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(15, 23, 42, 240), outline=(251, 191, 36, 255), width=5)
            d.text((cx0 + 44, cy0 + 36), "CHAPTER-9.PDF  ->  TRAP EXTRACTOR", font=font(F_MONO, 23), fill=(254, 240, 138, 255))
            d.text((cx0 + 48, cy0 + 96), f"{pages:02d}", font=font(F_MONO, 94), fill=WHITE)
            d.text((cx0 + 186, cy0 + 148), "PAGES", font=font(F_MONO, 24), fill=(203, 213, 225, 230))
            d.text((cx0 + 392, cy0 + 112), "->", font=font(F_PJS_8, 66), fill=(56, 189, 248, 255))
            d.text((cx0 + 530, cy0 + 96), f"{qs:02d}", font=font(F_MONO, 94),
                   fill=(52, 211, 153, 255) if lu >= 0.99 else (251, 191, 36, 255))
            d.text((cx0 + 668, cy0 + 148), "TRAP Qs", font=font(F_MONO, 22), fill=(167, 243, 208, 255))
            bx0, by0, bx1, by1 = cx0 + 44, cy0 + 236, cx1 - 44, cy0 + 278
            d.rounded_rectangle((bx0, by0, bx1, by1), radius=21, fill=(51, 65, 85, 255))
            d.rounded_rectangle((bx0, by0, bx0 + max(32, int((bx1 - bx0) * lu)), by1),
                                radius=21, fill=(16, 185, 129, 255) if lu >= 0.99 else (245, 158, 11, 255))
            if lu >= 0.99:
                draw_confetti(d, W // 2, cy0 + 180, (t - t0 - 3.2), seed=44)
                pill(d, W // 2, 560, "15 TRAP Qs IN 10 SECONDS!", font(F_PJS_8, 36),
                     bg=(16, 185, 129, 252), fg=WHITE, outline=WHITE, px=36, py=13)
            # Sweeping horizontal laser strictly over floating clay tiles
            ly = int(960 + (0.5 + 0.5 * math.sin(t * 5.4)) * 520)
            d.rectangle((80, ly - 12, W - 80, ly + 12), fill=(56, 189, 248, 72))
            d.rectangle((80, ly - 3, W - 80, ly + 3), fill=(255, 255, 255, 225))

        elif bi in (5, 6):
            # Interactive Science Trap: Pure water at 80°C -> pH < 7!
            qt0 = marks[5][0]
            lt_rev = t - marks[6][0] if bi == 6 else -1.0
            k_in = ease_out_back(clamp01((t - qt0) / 0.30), overshoot=1.6)
            yo = int((1.0 - min(1.0, k_in)) * -55)

            cx0, cy0, cx1, cy1 = 52, 112 + yo, W - 52, 646 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(255, 255, 255, 250), outline=(14, 165, 233, 255), width=6)
            pill_lbl = "TRAP QUESTION  •  TRY KARO!" if bi == 5 else (
                "TRAP!  NOT 7!" if 1.85 <= lt_rev < 3.00 else ("ANSWER: LESS THAN 7!" if lt_rev >= 3.00 else "3… 2… 1…")
            )
            pill_col = (2, 132, 199, 255) if bi == 5 else (
                (239, 68, 68, 255) if 1.85 <= lt_rev < 3.00 else ((16, 185, 129, 255) if lt_rev >= 3.00 else (234, 88, 12, 255))
            )
            d.rounded_rectangle((cx0 + 36, cy0 + 28, cx0 + 508, cy0 + 82), radius=27, fill=pill_col)
            d.text((cx0 + 62, cy0 + 40), pill_lbl, font=font(F_MONO, 24), fill=WHITE)

            total_quiz = (marks[6][0] + 1.8) - qt0
            rem = clamp01(1.0 - (t - qt0) / max(0.5, total_quiz))
            rx, ry, rr = cx1 - 82, cy0 + 58, 38
            d.ellipse((rx - rr, ry - rr, rx + rr, ry + rr), outline=(226, 232, 240, 255), width=9)
            d.arc((rx - rr, ry - rr, rx + rr, ry + rr), start=-90, end=-90 + int(360 * rem),
                  fill=(239, 68, 68, 255) if rem < 0.35 else (14, 165, 233, 255), width=10)
            cd_txt = "!" if rem <= 0.02 else str(max(1, int(math.ceil(rem * 3))))
            d.text((rx - d.textlength(cd_txt, font=font(F_MONO, 30)) / 2, ry - 18), cd_txt, font=font(F_MONO, 30), fill=INK)

            d.text((cx0 + 40, cy0 + 114), "Pure water at 80°C —", font=font(F_PJS_8, 42), fill=INK)
            d.text((cx0 + 40, cy0 + 170), "iska pH kya hoga?", font=font(F_PJS_8, 44), fill=(2, 132, 199, 255))

            if lt_rev >= 3.00:
                d.rounded_rectangle((cx0 + 40, cy0 + 236, cx0 + 600, cy0 + 286), radius=16,
                                    fill=(236, 253, 245, 255), outline=(16, 185, 129, 255), width=3)
                d.text((cx0 + 60, cy0 + 247), "Heat = Kw up -> pH ~6.3 (still neutral!)", font=font(F_MONO, 21), fill=(5, 150, 105, 255))

            opts = [("A", "< 7"), ("B", "= 7"), ("C", "> 7")]
            ow, ox = 278, cx0 + 40
            for idx, (code, lbl) in enumerate(opts):
                shk = 0
                if idx == 1 and 1.85 <= lt_rev < 3.00:
                    shk = int(math.sin(t * 95.0) * 10.0)
                    bg_o, out_o, fg_o = (239, 68, 68, 255), (185, 28, 28, 255), WHITE
                elif idx == 0 and lt_rev >= 3.00:
                    bg_o, out_o, fg_o = (16, 185, 129, 255), (5, 150, 105, 255), WHITE
                else:
                    bg_o, out_o, fg_o = (241, 245, 249, 255), (203, 213, 225, 255), INK
                d.rounded_rectangle((ox + shk, cy0 + 324, ox + ow + shk, cy0 + 462), radius=30,
                                    fill=bg_o, outline=out_o, width=5)
                ol_t = f"{code}. {lbl}"
                d.text((ox + shk + ow / 2 - d.textlength(ol_t, font=font(F_PJS_8, 44)) / 2, cy0 + 366),
                       ol_t, font=font(F_PJS_8, 44), fill=fg_o)
                ox += ow + 28

            if lt_rev >= 3.00:
                draw_confetti(d, cx0 + 40 + ow // 2, cy0 + 340, lt_rev - 3.00, seed=91)
                pill(d, W // 2, 682, "90% GET THIS WRONG IN EXAMS!", font(F_MONO, 24),
                     bg=(16, 185, 129, 252), fg=WHITE, outline=WHITE, px=30, py=11)
            elif bi == 5:
                pill(d, W // 2, 682, "COMMENT <7 OR =7 RIGHT NOW!", font(F_MONO, 24),
                     bg=(15, 23, 42, 238), fg=(254, 240, 138, 255), px=30, py=11)

        elif bi == 7:
            # 12:10 AM Midnight Clutch + Heartbeat Normalizes 142 -> 74 BPM!
            draw_particles(d, t, 77, 16, (110, 231, 183), 60, 720, 28, 8)
            pill(d, W // 2, 92, "12:10 AM  •  25 MIN LATER", f_tag,
                 bg=(16, 185, 129, 250), fg=WHITE, outline=WHITE, px=34, py=12)
            d.rounded_rectangle((62, 192, W - 62, 580), radius=38,
                                fill=(15, 23, 42, 240), outline=(52, 211, 153, 240), width=5)
            # Live BPM dropping 142 -> 74!
            p_m = ease_out_cubic(clamp01((t - t0) / 3.2))
            bpm_now = int(142 - 68 * p_m)
            d.text((104, 232), "HEART RATE", font=font(F_MONO, 23), fill=(186, 230, 253, 255))
            d.text((W - 104 - d.textlength(f"{bpm_now} BPM", font=font(F_MONO, 44)), 222),
                   f"{bpm_now} BPM", font=font(F_MONO, 44),
                   fill=(52, 211, 153, 255) if bpm_now < 90 else (251, 191, 36, 255))
            draw_ecg(d, 104, 322, W - 208, t, float(bpm_now), (52, 211, 153, 245) if bpm_now < 90 else (251, 191, 36, 245))
            # Mastery climbing 58% -> 100%
            mast = 0.58 + 0.42 * p_m
            d.text((104, 412), "CH-9 AUTO RETRY LOCK", font=font(F_MONO, 23), fill=(167, 243, 208, 255))
            pt = f"{int(mast * 100)}%"
            d.text((W - 104 - d.textlength(pt, font=font(F_MONO, 48)), 398), pt, font=font(F_MONO, 48), fill=WHITE)
            d.rounded_rectangle((104, 482, W - 104, 526), radius=22, fill=(30, 41, 59, 255))
            d.rounded_rectangle((104, 482, 104 + int((W - 208) * mast), 526), radius=22, fill=(16, 185, 129, 255))
            if mast >= 0.99:
                pill(d, W // 2, 616, "WEAKNESS: 0  •  READY TO SLEEP!", font(F_PJS_8, 32),
                     bg=(16, 185, 129, 252), fg=WHITE, outline=WHITE, px=34, py=12)

        elif bi == 8:
            # Morning After Redemption Card!
            k = ease_out_back(clamp01((t - t0) / 0.30), overshoot=1.5)
            yo = int((1.0 - min(1.0, k)) * -50)
            cx0, cy0, cx1, cy1 = 56, 114 + yo, W - 56, 582 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(255, 255, 255, 248), outline=(14, 165, 233, 240), width=5)
            dr = 11 + int(3 * abs(math.sin(t * 6.0)))
            d.ellipse((cx0 + 48 - dr, cy0 + 48 - dr, cx0 + 48 + dr, cy0 + 48 + dr), fill=(16, 185, 129, 255))
            d.text((cx0 + 78, cy0 + 34), "NEXT MORNING  •  ZERO PANIC", font=font(F_MONO, 24), fill=(2, 132, 199, 255))
            rows = [
                ("EXAM ROOM", "Block B • Room 204", (14, 165, 233), 0.30, "08:00 AM"),
                ("DATESHEET", "Chemistry • Updated", (124, 58, 237), 0.80, "SYNCED"),
                ("CHAPTER 9", "15 Trap Qs Mastered", (16, 185, 129), 1.30, "LOCKED"),
            ]
            for ri, (tag, lbl, col, dl, badge) in enumerate(rows):
                ry = cy0 + 106 + ri * 116
                on = (t - t0) >= dl
                d.rounded_rectangle((cx0 + 30, ry, cx1 - 30, ry + 96), radius=24,
                                    fill=(236, 253, 245, 255) if (on and ri == 2) else (241, 245, 249, 255),
                                    outline=(*col, 220 if on else 65), width=3)
                d.text((cx0 + 58, ry + 16), tag, font=font(F_MONO, 20), fill=(*col, 255))
                d.text((cx0 + 58, ry + 45), lbl, font=font(F_PJS_8, 32), fill=INK)
                btw = d.textlength(badge, font=font(F_MONO, 21))
                d.rounded_rectangle((cx1 - 52 - btw - 30, ry + 26, cx1 - 52, ry + 70), radius=22,
                                    fill=(*col, 255) if on else (148, 163, 184, 255))
                d.text((cx1 - 52 - btw - 15, ry + 35), badge, font=font(F_MONO, 21), fill=WHITE)

        else:
            # S10 Sunrise Victory + Pure Symbolic 3D Clay Logo + Immediate CTAs + Seamless Loop!
            draw_particles(d, t, 88, 18, (254, 243, 199), 60, 680, 28, 8)
            bl_u = max(0.0, t - t0)
            k = ease_out_back(clamp01(bl_u / 0.36), overshoot=1.8)
            lg_sz = int(206 * max(0.3, min(1.06, k)) * (1.0 + 0.03 * math.sin(t * 4.5)))
            cy_lg = 196
            for ri, rr in enumerate((138, 174)):
                a0 = int(math.degrees(t * (1.8 if ri == 0 else -1.3)))
                d.arc((W // 2 - rr, cy_lg - rr, W // 2 + rr, cy_lg + rr), start=a0, end=a0 + 115,
                      fill=(251, 191, 36, 190) if ri == 0 else (52, 211, 153, 175), width=5)
            base = paste_logo(base, logo, W // 2, cy_lg, lg_sz, shadow_c=(99, 102, 241, 185))
            d = ImageDraw.Draw(base)
            bt = "ClassPulse"
            f_br = font(F_PJS_8, 76)
            draw_shadow_text(d, (W - d.textlength(bt, font=f_br)) / 2, 336, bt, f_br, WHITE)
            pill(d, W // 2, 444, "FREE  •  CODE: 10-DEMO", font(F_MONO, 29),
                 bg=(15, 23, 42, 242), fg=(167, 243, 208, 255), outline=(52, 211, 153, 235), px=36, py=12)
            bp = int(6 * math.sin(t * 7.2))
            d.rounded_rectangle((78, 558 + bp, 514, 644 + bp), radius=43, fill=(251, 191, 36, 252), outline=WHITE, width=4)
            bkx, bky = 118, 586 + bp
            d.polygon([(bkx, bky), (bkx + 20, bky), (bkx + 20, bky + 29), (bkx + 10, bky + 20), (bkx, bky + 29)], fill=INK)
            d.text((156, 588 + bp), "SAVE FOR EXAMS", font=f_btn, fill=INK)
            d.rounded_rectangle((566, 558 - bp, 1002, 644 - bp), radius=43, fill=(124, 58, 237, 252), outline=WHITE, width=4)
            px0, py0 = 606, 601 - bp
            d.polygon([(px0, py0 - 12), (px0 + 25, py0), (px0, py0 + 12), (px0 + 7, py0)], fill=WHITE)
            d.text((646, 588 - bp), "TAG LATE FRIEND", font=f_btn, fill=WHITE)
            ft = "classpulse-blond.vercel.app"
            d.text(((W - d.textlength(ft, font=font(F_MONO, 22))) / 2, 1828), ft, font=font(F_MONO, 22), fill=(226, 232, 240, 225))

        # ZERO top progress bar!
        draw_karaoke_caption(d, t, caps)

        rgb = base.convert("RGB")
        if fi in qa_map:
            qa_thumbs[qa_map[fi]] = rgb.resize((220, 391), Image.Resampling.LANCZOS)
        ff.stdin.write(rgb.tobytes())
        if fi % 300 == 0 or fi == total_frames - 1:
            print(f"  frame {fi + 1}/{total_frames} ({t:5.1f}s)", flush=True)

    ff.stdin.close()
    rc = ff.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg exited with {rc}")

    tw, th = 220, 391
    sheet = Image.new("RGB", (tw * 5 + 36, th * 2 + 68), (10, 12, 22))
    sd = ImageDraw.Draw(sheet)
    labels = [
        "S1 11:45 Ping", "S2 Dead Calls", "S3 30p/0 Sleep", "S4 Plot Twist", "S5 PDF Trap Qs",
        "S6 80C Beaker", "S7 pH < 7 Win", "S8 12:10 Clutch", "S9 Morning Gate", "S10 Loop CTA"
    ]
    f_l = font(F_MONO, 15)
    for idx, im in enumerate(qa_thumbs):
        if im is None:
            continue
        r, c = divmod(idx, 5)
        x, y = 6 + c * (tw + 6), 26 + r * (th + 30)
        sheet.paste(im, (x, y))
        sd.text((x + 4, y - 20), labels[idx], font=f_l, fill=(226, 232, 240))
    sheet_path = ROOT / "contact-sheet-v6-2x5.jpg"
    sheet.save(sheet_path, quality=92)
    print(f"DONE! MP4 -> {out_mp4} ({out_mp4.stat().st_size / 1e6:.2f} MB) | SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    render()
