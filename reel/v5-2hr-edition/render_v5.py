#!/usr/bin/env python3
"""
ClassPulse v5 — "2 Hours Before Exam" (Anti-Skip Retention Edition)
Built specifically from real Instagram Reel analytics on v4-r3-last-day-rev.mp4:
  371 views | 8 likes | 4 shares (1.08% share rate!) | 52% skip rate -> FIX THE 52% SKIP + MID-REEL DIPS

Upgrades over v4:
  - 9 brand-new bespoke 3D clay visuals (zero reused frames, all verified >45% clean top space)
  - 22+ visual micro-beats (~2.5s rhythm instead of 10s static holds)
  - Frame-0 Crash Zoom + Impact Shake + Sub-Boom + Alarm double-beep (zero slow fade, NO logo in first 3s)
  - 3-Step Open Loop checklist (1 -> 2 -> 3 locks retention to ~40s)
  - Record-scratch comparison: Passive Reading (12%) vs Active Recall (78%)
  - Interactive tricky exam quiz (Work 2x, Time 0.5x -> Power = 4x!) with 3-2-1 ticking ring,
    red wrong-answer fakeout shake ("2x? GALAT!"), then emerald confetti win burst
  - Mistake-Lock retry loop visual (62% -> 100% locked!)
  - Seamless verbal + visual loop bridge back to Frame 0
  - ZERO top progress bar | ZERO face/hero overlap | Pure symbolic 3D clay logo only at s9-s10
  - Specs: 1080x1920, 30fps, exact 60.000s, H.264 yuv420p +faststart, AAC 48kHz stereo.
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
TMP_DIR = Path("/tmp/v5-2hr-tmp")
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
def tighten_wav(arr: np.ndarray, thr: float = 0.012, max_gap_s: float = 0.20, keep_gap_s: float = 0.11) -> np.ndarray:
    """Trim leading/trailing silence and shorten long dead-air gaps without altering pitch."""
    mono = np.abs(arr).max(axis=1)
    win = int(0.015 * SR)
    if mono.size < win * 4:
        return arr
    # Fast moving average energy envelope
    env = np.convolve(mono, np.ones(win, np.float32) / win, mode="same")
    active = env > thr
    if not active.any():
        return arr
    idx0 = max(0, int(np.argmax(active)) - int(0.03 * SR))
    idx1 = min(arr.shape[0], arr.shape[0] - int(np.argmax(active[::-1])) + int(0.05 * SR))
    arr = arr[idx0:idx1]
    active = active[idx0:idx1]

    # Collapse interior silent spans > max_gap_s to keep_gap_s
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


# ---------------- Procedural Audio Engine (128 BPM High-Retention Sound Design) ----------------
def synth_note(tl: np.ndarray, freq: float, decay: float, mode: str = "pluck") -> np.ndarray:
    m = tl >= 0
    out = np.zeros_like(tl)
    tt = tl[m]
    if tt.size == 0:
        return out
    if mode == "pluck":
        sig = np.sin(2 * math.pi * freq * tt) * 0.68 + np.sin(4 * math.pi * freq * tt) * 0.24 + np.sin(6 * math.pi * freq * tt) * 0.08
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 280))
    elif mode == "bass":
        sig = np.tanh((np.sin(2 * math.pi * freq * tt) * 0.85 + np.sin(4 * math.pi * freq * tt) * 0.35) * 1.5)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 140))
    elif mode == "chime":
        sig = np.sin(2 * math.pi * freq * tt) * 0.65 + np.sin(4 * math.pi * freq * tt) * 0.25 + np.sin(6 * math.pi * freq * tt) * 0.10
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 420))
    else:
        sig = np.sin(2 * math.pi * freq * tt)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 200))
    out[m] = sig * env
    return out


def add_boom(L, R, tc: float, amp: float = 0.30, dur: float = 0.42):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    ph = 2 * math.pi * np.cumsum(135 * np.exp(-tt * 9.5) + 38) / SR
    sig = np.tanh(np.sin(ph) * 1.5) * np.exp(-tt * 6.0) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_beep(L, R, tc: float, freq: float = 1520.0, amp: float = 0.15, dur: float = 0.08):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    sig = (np.sin(2 * math.pi * freq * tt) * 0.8 + np.sin(4 * math.pi * freq * tt) * 0.2)
    env = np.sin(math.pi * tt / dur) ** 0.4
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
    sub = np.sin(2 * math.pi * (105 * np.exp(-u * 2.5) + 42) * u * dur) * np.exp(-((u - 0.5) * 4.2) ** 2) * 0.45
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


def add_scratch(L, R, tc: float, amp: float = 0.16, dur: float = 0.24):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    f = 920 * np.exp(-u * 3.8) + 95 + 180 * np.sin(u * 28.0) * (1 - u)
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = np.tanh(np.sin(ph) * 2.1) * np.exp(-u * 2.2) * amp
    L[s:e] += sig
    R[s:e] += sig * 0.92


def add_buzzer(L, R, tc: float, amp: float = 0.18, dur: float = 0.28):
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
    f = 220 * (6.2 ** u)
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
    print("[audio] Loading & tightening 10 voice-02 clips...", flush=True)
    clips = [tighten_wav(read_mp3_to_stereo_f32(AUDIO_DIR / f"v5-s{i}.mp3")) for i in range(1, 11)]
    raw_durs = [c.shape[0] / SR for c in clips]
    raw_tot = sum(raw_durs)

    lead_in = 0.06  # Instant spoken hook at 0.06s! Zero dead intro!
    tail_pad = 0.50  # Seamless loop cut right after "...bologe..."!
    gaps = [0.22, 0.24, 0.24, 0.24, 0.30, 0.28, 0.22, 0.24, 0.22]  # 9 tight transitions
    gap_tot = sum(gaps)
    avail = TARGET_DUR - lead_in - tail_pad - gap_tot
    tempo = max(1.00, min(1.16, raw_tot / avail))
    print(f"[audio] trimmed_sum={raw_tot:.3f}s gaps={gap_tot:.2f}s target_vo={avail:.2f}s -> tempo={tempo:.4f}x", flush=True)

    stretched = [time_stretch_wav(c, tempo, f"s{i}") for i, c in enumerate(clips, 1)]
    s_durs = [c.shape[0] / SR for c in stretched]
    # Rebalance tiny residual so final clip lands cleanly at 59.50s (0.50s zoom loop)
    resid = TARGET_DUR - lead_in - tail_pad - sum(s_durs)
    gap_scale = resid / gap_tot if resid > 0.9 else 1.0
    gaps_adj = [max(0.16, g * gap_scale) for g in gaps]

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

    # Normalize VO cleanly before mixing
    vo_peak = max(float(np.abs(vo_L).max()), float(np.abs(vo_R).max()), 1e-4)
    vo_gain = 0.88 / vo_peak
    vo_L *= vo_gain
    vo_R *= vo_gain

    # ---- 128 BPM Driving Synth-Pop / Exam-Sprint Pulse Bed ----
    rng = np.random.default_rng(505)
    t = np.arange(N, dtype=np.float32) / SR
    mL = np.zeros(N, dtype=np.float32)
    mR = np.zeros(N, dtype=np.float32)

    bpm = 128.0
    beat_s = 60.0 / bpm
    # Minor driving progression -> lifts to triumphant major at s9!
    prog_minor = [(110.0, [220, 261.6, 329.6]), (87.3, [174.6, 220, 261.6]),
                  (130.8, [261.6, 329.6, 392.0]), (98.0, [196.0, 246.9, 293.7])]
    prog_win = [(130.8, [261.6, 329.6, 392.0]), (146.8, [293.7, 369.9, 440.0]),
                (164.8, [329.6, 415.3, 493.9]), (196.0, [392.0, 493.9, 587.3])]

    s9_t = marks[8][0]
    n_beats = int(TARGET_DUR / beat_s) + 1
    for b in range(n_beats):
        tb = b * beat_s
        if tb >= TARGET_DUR:
            break
        bar_idx = (b // 4) % 4
        beat_in_bar = b % 4
        root, chord = (prog_win if tb >= s9_t else prog_minor)[bar_idx]

        # Punchy kick on every beat (slightly stronger during hooks & sprint)
        s0, e0 = int(tb * SR), min(N, int((tb + 0.22) * SR))
        if e0 > s0:
            tt = np.arange(e0 - s0, dtype=np.float32) / SR
            ph = 2 * math.pi * np.cumsum(142 * np.exp(-tt * 28) + 46) / SR
            k_amp = 0.24 if (tb < marks[2][0] or tb >= marks[3][0]) else 0.19
            kick = np.sin(ph) * np.exp(-tt * 14) * k_amp
            mL[s0:e0] += kick
            mR[s0:e0] += kick

        # Crisp offbeat hi-hat
        th = tb + beat_s * 0.5
        sh, eh = int(th * SR), min(N, int((th + 0.045) * SR))
        if eh > sh:
            ht = np.arange(eh - sh, dtype=np.float32) / SR
            hat = rng.standard_normal(eh - sh).astype(np.float32) * np.exp(-ht * 85) * 0.048
            mL[sh:eh] += hat * 0.85
            mR[sh:eh] += hat * 1.15

        # Driving bass pulse on beats 0 & 2 (+ syncopated 2.5)
        if beat_in_bar in (0, 2):
            sb, eb = int(tb * SR), min(N, int((tb + 0.40) * SR))
            if eb > sb:
                bt = np.arange(eb - sb, dtype=np.float32) / SR
                bs = synth_note(bt, root, 6.2, "bass") * 0.13
                mL[sb:eb] += bs
                mR[sb:eb] += bs

        # Sparkling arpeggio plucks (gives relentless forward momentum)
        for sub in range(2):
            tp = tb + sub * beat_s * 0.5
            sp, ep = int(tp * SR), min(N, int((tp + 0.28) * SR))
            if ep > sp:
                pt = np.arange(ep - sp, dtype=np.float32) / SR
                freq = chord[(b * 2 + sub) % len(chord)] * (2.0 if tb >= s9_t else 1.0)
                plk = synth_note(pt, freq, 9.5, "pluck") * 0.055
                pan = 0.65 if (sub == 0) else 1.35
                mL[sp:ep] += plk * pan * 0.72
                mR[sp:ep] += plk * (2.0 - pan) * 0.72

    # Smooth ducking envelope following VO energy
    vo_env = np.sqrt(vo_L * vo_L + vo_R * vo_R)
    win = int(0.08 * SR)
    vo_smooth = np.convolve(vo_env, np.ones(win, np.float32) / win, mode="same")
    duck = np.clip(1.0 - vo_smooth * 2.2, 0.34, 0.92)
    mL *= duck * 0.85
    mR *= duck * 0.85

    # ---- High-Retention Synced SFX Layer ----
    sxL = np.zeros(N, dtype=np.float32)
    sxR = np.zeros(N, dtype=np.float32)

    # Frame 0 thumb-stop impact! Boom + double alarm beep
    add_boom(sxL, sxR, 0.01, amp=0.34, dur=0.45)
    add_beep(sxL, sxR, 0.04, 1680.0, 0.14, 0.07)
    add_beep(sxL, sxR, 0.17, 1680.0, 0.14, 0.07)
    add_pop(sxL, sxR, 1.55, 220, 620, 0.14, 0.09)  # "PHENK DE!" stamp

    # Scene cut directional whooshes
    for ci in range(1, 10):
        tc = marks[ci][0] - 0.10
        add_whoosh(sxL, sxR, tc, 0.34, 0.18, 1 if ci % 2 == 1 else -1, rng)

    # S2 record-scratch pain interrupt
    add_scratch(sxL, sxR, marks[1][0] + 0.15, amp=0.18)
    add_pop(sxL, sxR, marks[1][0] + 2.4, 180, 480, 0.11)  # bars slam

    # S3 3-step open-loop slot pops
    for k in range(3):
        add_pop(sxL, sxR, marks[2][0] + 0.4 + k * 0.25, 420 + k * 140, 880 + k * 160, 0.11)

    # S4 rising PDF scan sweep -> chord pop at 100%
    add_riser(sxL, sxR, marks[3][0] + 0.2, 3.0, amp=0.10)
    add_win_chord(sxL, sxR, marks[3][0] + 3.25, amp=0.085)

    # S5/S6 Quiz challenge ticks + buzzer fakeout + emerald win burst!
    for k in range(5):
        add_tick(sxL, sxR, marks[4][0] + 2.4 + k * 0.65, 1750 + k * 120, 0.12)
    add_tick(sxL, sxR, marks[5][0] + 0.05, 2200, 0.16)
    add_tick(sxL, sxR, marks[5][0] + 0.55, 2350, 0.16)
    add_tick(sxL, sxR, marks[5][0] + 1.05, 2500, 0.18)
    add_buzzer(sxL, sxR, marks[5][0] + 2.15, amp=0.19, dur=0.28)   # "2x? GALAT!"
    add_boom(sxL, sxR, marks[5][0] + 3.30, amp=0.26, dur=0.35)     # "4x!" slam
    add_win_chord(sxL, sxR, marks[5][0] + 3.32, amp=0.13)

    # S7 Mistake-lock ring completion sparkle
    add_riser(sxL, sxR, marks[6][0] + 1.0, 2.5, amp=0.08)
    add_win_chord(sxL, sxR, marks[6][0] + 3.6, amp=0.095)

    # S8 Sync badge pops
    for k in range(3):
        add_pop(sxL, sxR, marks[7][0] + 0.5 + k * 0.45, 520 + k * 110, 980 + k * 110, 0.10)

    # S9 Triumphant brand reveal chord + final loop whoosh
    add_win_chord(sxL, sxR, marks[8][0] + 0.25, amp=0.10)
    add_riser(sxL, sxR, TARGET_DUR - 0.85, 0.80, amp=0.12)

    # Final stereo master bus with soft saturation limiter (punchy ~-15 dB phone loudness, zero clip)
    mix_L = vo_L * 1.15 + mL * 1.05 + sxL * 1.05
    mix_R = vo_R * 1.15 + mR * 1.05 + sxR * 1.05
    mix = np.stack([mix_L, mix_R], axis=1)
    peak = float(np.abs(mix).max())
    mix = np.tanh(mix / max(peak, 1e-4) * 1.48) * 0.94

    master_wav = TMP_DIR / "v5-master-60s.wav"
    write_stereo_wav(master_wav, mix)
    master_m4a = AUDIO_DIR / "v5-master-60s.m4a"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(master_wav),
         "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", str(master_m4a)],
        check=True,
    )
    print(f"[audio] Master saved -> {master_m4a}", flush=True)
    return master_m4a, marks


# ---------------- Drawing Primitives (Clean Top Safe-Zone, Zero Face Overlap) ----------------
def pill(d: ImageDraw.ImageDraw, cx: int, y: int, text: str, fnt: ImageFont.FreeTypeFont,
         bg: tuple, fg: tuple, outline: tuple | None = None, px: int = 34, py: int = 13, ow: int = 3):
    tw = d.textlength(text, font=fnt)
    bb = fnt.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=fnt, fill=fg)
    return x0, y0, x1, y1


def draw_particles(d: ImageDraw.ImageDraw, t: float, seed: int, count: int, col_rgb: tuple,
                   y_min: int = 60, y_max: int = 740, speed: float = 34.0, r_max: int = 9):
    rng = np.random.default_rng(seed)
    xs = rng.uniform(45, W - 45, count)
    ys = rng.uniform(y_min, y_max, count)
    rs = rng.uniform(3.0, r_max, count)
    ps = rng.uniform(0, 6.28, count)
    for i in range(count):
        yy = y_min + ((ys[i] - y_min - t * speed * (0.6 + 0.6 * (i % 3) / 2)) % (y_max - y_min))
        xx = xs[i] + math.sin(t * 1.9 + ps[i]) * 24
        al = int(85 + 125 * (0.5 + 0.5 * math.sin(t * 3.4 + ps[i])))
        rr = rs[i]
        d.ellipse((xx - rr, yy - rr, xx + rr, yy + rr), fill=(*col_rgb, al))


def draw_confetti(d: ImageDraw.ImageDraw, cx: float, cy: float, age: float, seed: int = 77):
    if age < 0 or age > 1.35:
        return
    rng = np.random.default_rng(seed)
    cols = [(16, 185, 129), (251, 191, 36), (99, 102, 241), (255, 107, 74), (255, 255, 255)]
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


def top_scrim(tint_rgb: tuple, alpha_top: int = 195, h_end: int = 980) -> Image.Image:
    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)
    a = np.zeros(H, dtype=np.float32)
    m = yy < (h_end / H)
    u = yy[m] / (h_end / H)
    # Smooth cosine-ish falloff so zero horizontal seam ever appears!
    a[m] = alpha_top * ((1.0 - u) ** 1.9)
    # Soft bottom caption readability vignette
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
    """Smooth Higgsfield-style virtual camera move (dolly/crash zoom, whip pan, Dutch angle)."""
    sw, sh = src.size
    if abs(angle_deg) > 0.05:
        rot = src.rotate(angle_deg, resample=Image.Resampling.BILINEAR, expand=False)
    else:
        rot = src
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


def draw_karaoke_caption(d: ImageDraw.ImageDraw, t: float, caps: list):
    f_cap = font(F_PJS_8, 44)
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
                                radius=22, fill=(8, 12, 26, 228))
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


def draw_shadow_text(d: ImageDraw.ImageDraw, x: float, y: float, txt: str, fnt, fill, shadow=(0, 0, 0, 155), off: int = 5):
    d.text((x + off, y + off), txt, font=fnt, fill=shadow)
    d.text((x, y), txt, font=fnt, fill=fill)


# ---------------- Main Renderer ----------------
def render():
    master_m4a, marks = build_audio()
    cuts = [marks[i][0] for i in range(1, 10)]

    # Build tight karaoke caption chunks synced directly to marks
    def split2(si: int, l1: list[str], c1: tuple, l2: list[str], c2: tuple, frac: float = 0.50):
        a, b = marks[si]
        m = a + (b - a) * frac
        return [(a, m, l1, c1), (m, b + 0.14, l2, c2)]

    caps = []
    caps += split2(0, ["Exam mein sirf 2 ghante?", "Highlighter phenk de!"], (248, 113, 113),
                   ["Yeh galti 90% students", "har baar karte hain!"], (251, 191, 36), 0.54)
    caps += split2(1, ["40 page teen baar padh ke", "exam hall mein BLANK!"], (248, 113, 113),
                   ["Passive reading = sirf", "12% yaad rehta hai!"], (255, 107, 74), 0.50)
    caps += split2(2, ["Toppers ka 20-min sprint", "3 steps mein hota hai:"], (52, 211, 153),
                   ["Step 1: Kitaab band,", "seedha dimaag test karo!"], (251, 191, 36), 0.52)
    caps += split2(3, ["Step 2: 40-page PDF daalo", "No login • No upload!"], (255, 107, 74),
                   ["10 second mein sharp", "MCQ quiz READY!"], (52, 211, 153), 0.54)
    caps += split2(4, ["Chal, ek REAL question", "abhi try kar!"], (129, 140, 248),
                   ["Work 2x & Time half —", "Power kitna hoga?"], (251, 191, 36), 0.45)
    caps += split2(5, ["3… 2… 1…", "2x socha tha? GALAT!"], (248, 113, 113),
                   ["Answer hai 4x!", "Yahi jhatka yaad rehta hai."], (52, 211, 153), 0.50)
    caps += split2(6, ["Step 3 hai asli secret:", "har galat answer"], (129, 140, 248),
                   ["AUTO REPEAT hota hai", "100% LOCK hone tak!"], (52, 211, 153), 0.48)
    caps += split2(7, ["Datesheet, exam room,", "timetable ek screen pe!"], (56, 189, 248),
                   ["Subah exam gate pe", "zero WhatsApp chaos!"], (251, 191, 36), 0.52)
    caps += split2(8, ["20 min mein panic se", "pure CONFIDENCE!"], (52, 211, 153),
                   ["ClassPulse — FREE!", "Demo Code: 10-DEMO"], (129, 140, 248), 0.46)
    caps += split2(9, ["Study partner ko bhejo", "aur abhi SAVE kar lo!"], (251, 191, 36),
                   ["Warna agla exam aate", "hi phir bologe…"], (248, 113, 113), 0.54)

    img_names = [
        "v5-01-alarm-shock.jpg",
        "v5-02-rainbow-book.jpg",
        "v5-03-blank-hall.jpg",
        "v5-04-topper-secret.jpg",
        "v5-05-pdf-blast.jpg",
        "v5-06-quiz-timer.jpg",
        "v5-07-mistake-lock.jpg",
        "v5-08-exam-day-sync.jpg",
        "v5-09-walk-out-win.jpg",
    ]
    imgs = [load_cover_hi(IMG_DIR / nm) for nm in img_names]
    logo = Image.open(LOGO_PATH).convert("RGBA")

    # Precompute tinted top scrims for ultra crisp typography (zero horizontal seam, zero face overlap)
    scrims = {
        0: top_scrim((12, 10, 38), 215, 980),
        1: top_scrim((28, 10, 36), 218, 960),
        2: top_scrim((14, 28, 52), 185, 1020),
        3: top_scrim((8, 42, 42), 205, 980),
        4: top_scrim((76, 26, 22), 200, 960),
        5: top_scrim((14, 14, 58), 222, 980),
        6: top_scrim((8, 28, 58), 215, 980),
        7: top_scrim((12, 42, 74), 190, 980),
        8: top_scrim((24, 14, 48), 205, 980),
    }

    out_mp4 = OUT_DIR / "classpulse-60s-v5-2hr-edition.mp4"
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

    # 10 key-moment thumbnails for a crisp 2x5 visual QA contact sheet
    qa_ts = [
        0.95,
        marks[0][0] + 3.55,
        marks[1][0] + 3.5,
        marks[2][0] + 3.4,
        marks[3][0] + 3.8,
        marks[4][0] + 3.2,
        marks[5][0] + 3.9,
        marks[6][0] + 4.1,
        marks[7][0] + 3.4,
        marks[9][0] + 1.8,
    ]
    qa_map = {min(total_frames - 1, int(round(x * FPS))): i for i, x in enumerate(qa_ts)}
    qa_thumbs: list[Image.Image | None] = [None] * len(qa_ts)

    f_mega = font(F_PJS_8, 92)
    f_big = font(F_PJS_8, 72)
    f_clk = font(F_MONO, 76)
    f_sub = font(F_PJS_8, 42)
    f_tag = font(F_MONO, 25)
    f_btn = font(F_MONO, 24)

    for fi in range(total_frames):
        t = fi / FPS
        # Identify active VO beat (0..9)
        bi = 9
        for idx in range(10):
            nxt = cuts[idx] if idx < 9 else TARGET_DUR + 1.0
            if t < nxt:
                bi = idx
                break
        t0 = marks[bi][0] if bi > 0 else 0.0
        t1 = cuts[bi] if bi < 9 else TARGET_DUR
        u = clamp01((t - t0) / max(0.25, t1 - t0))

        # Map beat -> unique 3D clay image (beat 0 cuts fast at 2.65s for anti-skip!)
        if bi == 0:
            img_idx = 0 if (t < t0 + 2.65) else 1  # Fast visual cut inside first 2.7s!
        elif bi == 1:
            img_idx = 1 if (t < t0 + 2.0) else 2
        elif bi == 2:
            img_idx = 3
        elif bi == 3:
            img_idx = 4
        elif bi in (4, 5):
            img_idx = 5
        elif bi == 6:
            img_idx = 6
        elif bi == 7:
            img_idx = 7
        else:
            img_idx = 8

        # Higgsfield-inspired Camera Controls (max 2 moves/shot)
        zoom, dx, dy, ang = 1.04, 0.0, 0.0, 0.0
        whip_blur = 0.0
        whip_vert = False

        if bi == 0:
            if t < t0 + 2.65:
                # Crash Zoom In + Impact Micro-Shake on Frame 0!
                cz = ease_out_cubic(clamp01(t / 0.42))
                zoom = 1.18 - 0.14 * cz + 0.025 * math.sin(t * 2.2)
                shake_decay = math.exp(-t * 8.0) + 0.65 * math.exp(-abs(t - 0.45) * 14.0)
                dx = math.sin(t * 68.0) * 14.0 * shake_decay
                dy = math.cos(t * 54.0) * 10.0 * shake_decay - 18
            else:
                # Fast whip into rainbow highlighted textbook + Dutch angle!
                lt = t - (t0 + 2.65)
                zoom = 1.06 + 0.06 * ease_out_cubic(clamp01(lt / 2.2))
                ang = -2.0 + 0.6 * math.sin(lt * 2.5)
                dx = -16 * (1 - ease_out_cubic(clamp01(lt / 0.25)))
                whip_blur = max(0.0, 1.0 - lt / 0.16)
        elif bi == 1:
            if img_idx == 1:
                zoom = 1.10 + 0.03 * u
                ang = 1.6
            else:
                lt = t - (t0 + 2.0)
                zoom = 1.04 + 0.05 * ease_out_cubic(clamp01(lt / 3.0))
                whip_blur = max(0.0, 1.0 - lt / 0.14)
                dy = -16
        elif bi == 2:
            zoom = 1.02 + 0.07 * ease_in_out(u)  # Smooth Dolly In
            dy = -14
        elif bi == 3:
            # Speed Ramp push
            zoom = 1.03 + 0.08 * (u ** 1.6)
            dy = -12 + 12 * math.sin(u * math.pi)
        elif bi == 4:
            # Subtle handheld tension
            zoom = 1.05 + 0.03 * u
            dx = math.sin(t * 5.2) * 7.0
            dy = math.cos(t * 4.1) * 5.0 - 12
        elif bi == 5:
            # Crash zoom on "GALAT!" (2.15) & "4x!" (3.30)
            lt = t - t0
            s_buzz = math.exp(-abs(lt - 2.15) * 14.0)
            s_win = math.exp(-abs(lt - 3.30) * 10.0)
            zoom = 1.06 + 0.06 * ease_out_cubic(clamp01(lt / 3.4)) + 0.05 * s_win
            dx = math.sin(t * 82.0) * 15.0 * s_buzz
            dy = math.cos(t * 64.0) * 8.0 * s_buzz - 14
        elif bi == 6:
            # Slow Dolly Zoom tension
            zoom = 1.10 - 0.06 * ease_in_out(u)
            dy = -16
        elif bi == 7:
            # Whip Pan Up airy daylight
            zoom = 1.04 + 0.04 * u
            whip_vert = True
            whip_blur = max(0.0, 1.0 - (t - t0) / 0.18)
            dy = -10
        elif bi == 8:
            # Hero Dolly Out sunset victory
            zoom = 1.11 - 0.07 * ease_in_out(u)
            dy = -16
        else:
            # CTA + last 0.85s accelerating Zoom-Glow Loop Bridge back into Frame 0!
            loop_u = clamp01((t - (TARGET_DUR - 0.85)) / 0.85)
            zoom = 1.04 + 0.14 * (loop_u ** 2.2)
            dy = -16

        # Directional whip blur on scene transitions
        for ct in cuts:
            dist = abs(t - ct)
            if dist < 0.14:
                whip_blur = max(whip_blur, 1.0 - dist / 0.14)

        bg = draw_camera_frame(imgs[img_idx], zoom, dx, dy, ang)
        if whip_blur > 0.05:
            bg = apply_whip_blur(bg, whip_blur, vertical=whip_vert)

        # Tiny bright punch flash on key dopamine moments (0.00s, 3.30s, 4x win, loop!)
        flash = 0.0
        if t < 0.12:
            flash = 0.28 * (1.0 - t / 0.12)
        if bi == 5 and 3.28 <= t - t0 <= 3.56:
            flash = max(flash, 0.30 * (1.0 - (t - t0 - 3.28) / 0.28))
        if t > TARGET_DUR - 0.35:
            flash = max(flash, 0.42 * ((t - (TARGET_DUR - 0.35)) / 0.35))
        if flash > 0.01:
            bg = ImageEnhance.Brightness(bg).enhance(1.0 + flash)

        base = Image.alpha_composite(bg.convert("RGBA"), scrims[img_idx])
        d = ImageDraw.Draw(base)

        # ================= SCENE-BY-SCENE KINETIC UI (STRICTLY y = 70..780, ZERO FACE OVERLAP!) =================
        if bi == 0:
            if t < t0 + 2.65:
                # HOOK A (0.00 - 2.65s): NO LOGO! Instant pattern interrupt!
                pill(d, W // 2, 92, "EXAM ALERT  •  STOP SCROLLING", f_tag,
                     bg=(220, 38, 38, 250), fg=WHITE, outline=(254, 202, 202, 235), px=32, py=12)
                rem_s = max(0, 59 - int(t * 2.0))
                ck = f"01:59:{rem_s:02d}"
                cw = d.textlength(ck, font=f_clk)
                draw_shadow_text(d, (W - cw) / 2, 182, ck, f_clk, (251, 191, 36, 255))
                h1 = "2 GHANTE BACHE!"
                draw_shadow_text(d, (W - d.textlength(h1, font=f_big)) / 2, 294, h1, f_big, WHITE)
                # Slam-down command stamp right at t = 0.42s so even 1-second viewers catch the hook!
                if t >= 0.42:
                    sk = ease_out_back(clamp01((t - 0.42) / 0.22), overshoot=2.2)
                    sy = int(420 - (1.0 - min(1.0, sk)) * 55)
                    d.rounded_rectangle((96, sy, W - 96, sy + 106), radius=26,
                                        fill=(239, 68, 68, 252), outline=WHITE, width=5)
                    st = "HIGHLIGHTER PHENK DE!"
                    d.text(((W - d.textlength(st, font=font(F_PJS_8, 48))) / 2, sy + 24),
                           st, font=font(F_PJS_8, 48), fill=WHITE)
                # Crisp curiosity teaser pill below (no emoji/glyph box!)
                if t >= 1.15:
                    pill(d, W // 2, 574, "90% STUDENTS DO THIS MISTAKE", font(F_MONO, 24),
                         bg=(15, 23, 42, 238), fg=(254, 240, 138, 255), px=30, py=11)
            else:
                # HOOK B (2.65s -> cut): Rainbow book expose + Open Loop!
                lt = t - (t0 + 2.65)
                pill(d, W // 2, 118, "THE 40-PAGE TRAP", f_tag,
                     bg=(239, 68, 68, 248), fg=WHITE, px=32, py=12)
                k_st = ease_out_back(clamp01(lt / 0.24), overshoot=2.1)
                sy = int(218 - (1.0 - min(1.0, k_st)) * 60)
                d.rounded_rectangle((96, sy, W - 96, sy + 138), radius=32,
                                    fill=(15, 23, 42, 242), outline=(248, 113, 113, 255), width=6)
                tx = "X   0% ACTUALLY YAAD"
                d.text(((W - d.textlength(tx, font=font(F_PJS_8, 52))) / 2, sy + 36),
                       tx, font=font(F_PJS_8, 52), fill=(252, 165, 165, 255))
                if lt > 0.55:
                    pill(d, W // 2, 412, "WAIT FOR STEP #3  •  GAME CHANGER", font(F_MONO, 24),
                         bg=(16, 185, 129, 250), fg=WHITE, outline=WHITE, px=32, py=13)
                pill(d, W // 2, 520, "40 PAGES  ->  20 MIN SPRINT", font(F_PJS_8, 36),
                     bg=(251, 191, 36, 248), fg=INK, px=34, py=12)

        elif bi == 1:
            # Beat 2: Racing Clay Bars (Passive 12% vs Active Recall 78%)
            pill(d, W // 2, 102, "SCIENCE OF MEMORY", f_tag,
                 bg=(15, 23, 42, 240), fg=(125, 211, 252, 255), outline=(56, 189, 248, 220), px=32, py=12)
            # Card wrapper
            d.rounded_rectangle((62, 192, W - 62, 608), radius=36,
                                fill=(15, 23, 42, 236), outline=(148, 163, 184, 150), width=4)
            # Bar 1: Passive Reading = 12%
            p1 = ease_out_cubic(clamp01((t - t0) / 1.4)) * 0.12
            d.text((104, 238), "RE-READING 3x  (HIGHLIGHT)", font=font(F_MONO, 23), fill=(252, 165, 165, 255))
            d.rounded_rectangle((104, 286, W - 104, 356), radius=24, fill=(30, 41, 59, 255))
            bw = int((W - 208) * p1)
            d.rounded_rectangle((104, 286, 104 + max(36, bw), 356), radius=24, fill=(239, 68, 68, 255))
            d.text((W - 220, 294), f"{int(p1 * 100)}%", font=font(F_MONO, 40), fill=(252, 165, 165, 255))

            # Bar 2: Active MCQ Recall = 78%
            p2 = ease_out_cubic(clamp01((t - t0 - 1.1) / 1.9)) * 0.78
            d.text((104, 414), "ACTIVE MCQ RECALL  (1x)", font=font(F_MONO, 23), fill=(110, 231, 183, 255))
            d.rounded_rectangle((104, 462, W - 104, 532), radius=24, fill=(30, 41, 59, 255))
            bw2 = int((W - 208) * p2)
            d.rounded_rectangle((104, 462, 104 + max(36, bw2), 532), radius=24, fill=(16, 185, 129, 255))
            d.text((W - 230, 470), f"{int(p2 * 100)}%", font=font(F_MONO, 40), fill=WHITE)
            if p2 > 0.70:
                pill(d, W // 2, 646, "6.5x FASTER RECALL!", font(F_PJS_8, 34),
                     bg=(16, 185, 129, 250), fg=WHITE, outline=WHITE, px=36, py=12)

        elif bi == 2:
            # Beat 3: 3-Step Open Loop Checklist (locks viewers in!)
            draw_particles(d, t, 44, 16, (110, 231, 183), 70, 720, 32, 8)
            pill(d, W // 2, 102, "20-MIN TOPPER RULE", f_tag,
                 bg=(16, 185, 129, 248), fg=WHITE, px=34, py=12)
            slots = [
                ("01", "Book band. Test dimaag!", True, 0.35),
                ("02", "PDF  ->  Instant MCQs", False, 0.85),
                ("03", "???  (SECRET STEP!)", False, 1.35),
            ]
            for idx, (num, txt, active, dl) in enumerate(slots):
                if t < t0 + dl:
                    continue
                sk = ease_out_back(clamp01((t - t0 - dl) / 0.28), overshoot=1.6)
                ry = 204 + idx * 144 + int((1.0 - min(1.0, sk)) * 40)
                bg_c = (255, 255, 255, 248) if active else (15, 23, 42, 224)
                out_c = (16, 185, 129, 255) if active else ((251, 191, 36, 220) if idx == 2 else (148, 163, 184, 150))
                d.rounded_rectangle((74, ry, W - 74, ry + 116), radius=30, fill=bg_c, outline=out_c, width=5)
                badge_bg = (16, 185, 129, 255) if active else ((251, 191, 36, 255) if idx == 2 else (71, 85, 105, 255))
                badge_fg = INK if idx == 2 else WHITE
                d.rounded_rectangle((102, ry + 24, 192, ry + 92), radius=18, fill=badge_bg)
                d.text((120, ry + 39), num, font=font(F_MONO, 30), fill=badge_fg)
                fg_c = INK if active else ((254, 240, 138, 255) if idx == 2 else (203, 213, 225, 235))
                d.text((222, ry + 34), txt, font=font(F_PJS_8, 38), fill=fg_c)

        elif bi == 3:
            # Beat 4: STEP 2 — Live PDF -> MCQ Explosion + Vertical Laser Sweep
            lu = clamp01((t - t0) / 3.2)
            pages = int(lu * 40)
            mcqs = int(lu * 15)
            pill(d, W // 2, 98, "STEP 02  •  NO LOGIN  •  NO UPLOAD", f_tag,
                 bg=(255, 255, 255, 248), fg=(234, 88, 12, 255), outline=(255, 107, 74, 245), px=30, py=12)
            cx0, cy0, cx1, cy1 = 70, 196, W - 70, 520
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(15, 23, 42, 238), outline=(255, 107, 74, 255), width=5)
            d.text((cx0 + 44, cy0 + 36), "CHAPTER.PDF  ->  MCQ QUIZ", font=font(F_MONO, 24), fill=(254, 215, 170, 255))
            # Giant split counters
            d.text((cx0 + 48, cy0 + 96), f"{pages:02d}", font=font(F_MONO, 94), fill=WHITE)
            d.text((cx0 + 186, cy0 + 148), "PAGES", font=font(F_MONO, 24), fill=(203, 213, 225, 230))
            d.text((cx0 + 392, cy0 + 112), "->", font=font(F_PJS_8, 66), fill=(251, 191, 36, 255))
            d.text((cx0 + 530, cy0 + 96), f"{mcqs:02d}", font=font(F_MONO, 94),
                   fill=(52, 211, 153, 255) if lu >= 0.99 else (251, 191, 36, 255))
            d.text((cx0 + 668, cy0 + 148), "MCQs", font=font(F_MONO, 24), fill=(167, 243, 208, 255))
            # Thick rounded progress bar
            bx0, by0, bx1, by1 = cx0 + 44, cy0 + 236, cx1 - 44, cy0 + 278
            d.rounded_rectangle((bx0, by0, bx1, by1), radius=21, fill=(51, 65, 85, 255))
            d.rounded_rectangle((bx0, by0, bx0 + max(32, int((bx1 - bx0) * lu)), by1),
                                radius=21, fill=(16, 185, 129, 255) if lu >= 0.99 else (255, 107, 74, 255))
            if lu >= 0.99:
                draw_confetti(d, W // 2, cy0 + 180, (t - t0 - 3.2), seed=33)
                pill(d, W // 2, 560, "READY IN 10 SECONDS!", font(F_PJS_8, 36),
                     bg=(16, 185, 129, 252), fg=WHITE, outline=WHITE, px=36, py=13)
            # Sweeping horizontal laser strictly over bottom textbook/cards area
            ly = int(940 + (0.5 + 0.5 * math.sin(t * 5.2)) * 560)
            d.rectangle((80, ly - 12, W - 80, ly + 12), fill=(255, 107, 74, 72))
            d.rectangle((80, ly - 3, W - 80, ly + 3), fill=(255, 255, 255, 220))

        elif bi in (4, 5):
            # Beat 5+6: Interactive viewer exam challenge (Work 2x, Time 0.5x -> Power = 4x!)
            qt0 = marks[4][0]
            lt_rev = t - marks[5][0] if bi == 5 else -1.0
            k_in = ease_out_back(clamp01((t - qt0) / 0.30), overshoot=1.6)
            yo = int((1.0 - min(1.0, k_in)) * -60)

            cx0, cy0, cx1, cy1 = 52, 118 + yo, W - 52, 650 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(255, 255, 255, 250), outline=(99, 102, 241, 255), width=6)
            pill_lbl = "CHALLENGE  •  GUESS PEHLE!" if bi == 4 else (
                "WRONG! 2x?" if 1.9 <= lt_rev < 3.25 else ("LOCKED! 4x = ANSWER" if lt_rev >= 3.25 else "3… 2… 1…")
            )
            pill_col = (74, 77, 230, 255) if bi == 4 else (
                (239, 68, 68, 255) if 1.9 <= lt_rev < 3.25 else ((16, 185, 129, 255) if lt_rev >= 3.25 else (234, 88, 12, 255))
            )
            d.rounded_rectangle((cx0 + 36, cy0 + 28, cx0 + 492, cy0 + 82), radius=27, fill=pill_col)
            d.text((cx0 + 62, cy0 + 40), pill_lbl, font=font(F_MONO, 24), fill=WHITE)

            # Live radial countdown ring!
            total_quiz = (marks[5][0] + 1.8) - qt0
            rem = clamp01(1.0 - (t - qt0) / max(0.5, total_quiz))
            rx, ry, rr = cx1 - 82, cy0 + 58, 38
            d.ellipse((rx - rr, ry - rr, rx + rr, ry + rr), outline=(226, 232, 240, 255), width=9)
            d.arc((rx - rr, ry - rr, rx + rr, ry + rr), start=-90, end=-90 + int(360 * rem),
                  fill=(239, 68, 68, 255) if rem < 0.35 else (255, 107, 74, 255), width=10)
            cd_txt = "!" if rem <= 0.02 else str(max(1, int(math.ceil(rem * 3))))
            d.text((rx - d.textlength(cd_txt, font=font(F_MONO, 30)) / 2, ry - 18),
                   cd_txt, font=font(F_MONO, 30), fill=INK)

            # Question
            d.text((cx0 + 40, cy0 + 112), "If Work = 2x  and  Time = ½x,", font=font(F_PJS_8, 40), fill=INK)
            d.text((cx0 + 40, cy0 + 168), "then POWER becomes…?", font=font(F_PJS_8, 44), fill=(67, 56, 202, 255))

            # Formula hint chip on reveal
            if lt_rev >= 3.25:
                d.rounded_rectangle((cx0 + 40, cy0 + 236, cx0 + 480, cy0 + 286), radius=16, fill=(236, 253, 245, 255), outline=(16, 185, 129, 255), width=3)
                d.text((cx0 + 62, cy0 + 247), "P = W/t = 2 / 0.5 = 4x!", font=font(F_MONO, 24), fill=(5, 150, 105, 255))

            # 3 Options (A shakes RED fakeout, B explodes EMERALD!)
            opts = [("A", "2x"), ("B", "4x"), ("C", "Same")]
            ow, ox = 278, cx0 + 40
            for idx, (code, lbl) in enumerate(opts):
                shk = 0
                if idx == 0 and 1.9 <= lt_rev < 3.25:
                    shk = int(math.sin(t * 95.0) * 10.0)
                    bg_o, out_o, fg_o = (239, 68, 68, 255), (185, 28, 28, 255), WHITE
                elif idx == 1 and lt_rev >= 3.25:
                    bg_o, out_o, fg_o = (16, 185, 129, 255), (5, 150, 105, 255), WHITE
                else:
                    bg_o, out_o, fg_o = (241, 245, 249, 255), (203, 213, 225, 255), INK
                d.rounded_rectangle((ox + shk, cy0 + 324, ox + ow + shk, cy0 + 462), radius=30,
                                    fill=bg_o, outline=out_o, width=5)
                ol_t = f"{code}. {lbl}"
                d.text((ox + shk + ow / 2 - d.textlength(ol_t, font=font(F_PJS_8, 42)) / 2, cy0 + 368),
                       ol_t, font=font(F_PJS_8, 42), fill=fg_o)
                ox += ow + 28

            # Confetti + floating +100 XP
            if lt_rev >= 3.25:
                age = lt_rev - 3.25
                draw_confetti(d, W // 2, cy0 + 340, age, seed=99)
                pill(d, W // 2, 686, "+100 XP  •  YAHI YAAD REHTA HAI!", font(F_MONO, 24),
                     bg=(16, 185, 129, 252), fg=WHITE, outline=WHITE, px=30, py=11)
            elif bi == 4:
                pill(d, W // 2, 686, "COMMENT YOUR GUESS NOW!", font(F_MONO, 24),
                     bg=(15, 23, 42, 238), fg=(254, 240, 138, 255), px=30, py=11)

        elif bi == 6:
            # Beat 7: STEP 3 — The Mistake-Lock Secret (62% -> 100% locked!)
            draw_particles(d, t, 66, 18, (125, 211, 252), 70, 720, 30, 8)
            pill(d, W // 2, 98, "STEP 03  •  ASLI GAME-CHANGER", f_tag,
                 bg=(124, 58, 237, 250), fg=WHITE, outline=(221, 214, 254, 230), px=34, py=12)
            # Loop flow card
            d.rounded_rectangle((62, 196, W - 62, 578), radius=38,
                                fill=(15, 23, 42, 238), outline=(56, 189, 248, 230), width=5)
            # Three chained pills: WRONG -> RE-TEST -> LOCKED!
            steps = [("WRONG ANS", (239, 68, 68), 0.25), ("AUTO RETRY", (245, 158, 11), 1.35), ("100% LOCK", (16, 185, 129), 2.45)]
            sx0 = 104
            for si, (stxt, scol, dl) in enumerate(steps):
                on = (t - t0) >= dl
                sw = 258
                d.rounded_rectangle((sx0, 252, sx0 + sw, 336), radius=24,
                                    fill=(*scol, 255) if on else (30, 41, 59, 255),
                                    outline=WHITE if on else (71, 85, 105, 255), width=4)
                d.text((sx0 + sw / 2 - d.textlength(stxt, font=font(F_MONO, 22)) / 2, 281),
                       stxt, font=font(F_MONO, 22), fill=WHITE if on else (148, 163, 184, 255))
                if si < 2:
                    d.text((sx0 + sw + 8, 268), "->", font=font(F_PJS_8, 34), fill=(226, 232, 240, 230))
                sx0 += sw + 52
            # Mastery bar climbing 62% -> 100%!
            p_m = 0.62 + 0.38 * ease_out_cubic(clamp01((t - t0 - 0.8) / 3.0))
            d.text((104, 386), "CHAPTER MASTERY LOCK", font=font(F_MONO, 24), fill=(186, 230, 253, 255))
            pt = f"{int(p_m * 100)}%"
            d.text((W - 104 - d.textlength(pt, font=font(F_MONO, 56)), 372), pt, font=font(F_MONO, 56),
                   fill=(52, 211, 153, 255) if p_m >= 0.99 else (251, 191, 36, 255))
            d.rounded_rectangle((104, 466, W - 104, 514), radius=24, fill=(30, 41, 59, 255))
            d.rounded_rectangle((104, 466, 104 + int((W - 208) * p_m), 514), radius=24,
                                fill=(16, 185, 129, 255) if p_m >= 0.99 else (56, 189, 248, 255))
            if p_m >= 0.99:
                draw_confetti(d, W // 2, 540, (t - t0 - 3.8), seed=55)
                pill(d, W // 2, 616, "ZERO WEAK TOPICS LEFT!", font(F_PJS_8, 34),
                     bg=(16, 185, 129, 250), fg=WHITE, outline=WHITE, px=34, py=12)

        elif bi == 7:
            # Beat 8: Exam-Day Bonus Sync Card (Clean bright corridor)
            k = ease_out_back(clamp01((t - t0) / 0.30), overshoot=1.5)
            yo = int((1.0 - min(1.0, k)) * -50)
            cx0, cy0, cx1, cy1 = 56, 118 + yo, W - 56, 586 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(255, 255, 255, 248), outline=(14, 165, 233, 240), width=5)
            dr = 11 + int(3 * abs(math.sin(t * 6.0)))
            d.ellipse((cx0 + 48 - dr, cy0 + 48 - dr, cx0 + 48 + dr, cy0 + 48 + dr), fill=(16, 185, 129, 255))
            d.text((cx0 + 78, cy0 + 34), "EXAM DAY  •  ALL SYNCED", font=font(F_MONO, 24), fill=(2, 132, 199, 255))
            rows = [
                ("DATESHEET", "Physics Paper — Today", (124, 58, 237), 0.35, "09:00 AM"),
                ("EXAM ROOM", "Block B • Room 204", (14, 165, 233), 0.85, "SEAT 18"),
                ("CHAPTER QUIZ", "40 pages -> 15 MCQs", (16, 185, 129), 1.35, "LOCKED"),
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
            # Beat 9 & 10: Transformation Proof + 3D Clay Brand Logo + Immediate CTAs + Seamless Loop!
            u_out = t - marks[8][0]
            if bi == 8 and u_out < 2.2:
                # Quick Before/After slam before brand mark floats in!
                pill(d, W // 2, 118, "20 MINUTES LATER", f_tag,
                     bg=(16, 185, 129, 250), fg=WHITE, px=34, py=12)
                d.rounded_rectangle((78, 224, W - 78, 360), radius=30, fill=(15, 23, 42, 235), outline=(248, 113, 113, 220), width=4)
                txt1 = "01:59  PANIC & BLANK"
                d.text(((W - d.textlength(txt1, font=font(F_PJS_8, 46))) / 2, 266), txt1, font=font(F_PJS_8, 46), fill=(252, 165, 165, 255))
                d.rounded_rectangle((78, 404, W - 78, 540), radius=30, fill=(16, 185, 129, 250), outline=WHITE, width=5)
                txt2 = "00:20  100% LOCKED!"
                d.text(((W - d.textlength(txt2, font=font(F_PJS_8, 48))) / 2, 446), txt2, font=font(F_PJS_8, 48), fill=WHITE)
            else:
                draw_particles(d, t, 88, 18, (254, 243, 199), 60, 740, 28, 8)
                bl_u = max(0.0, u_out - 2.2)
                k = ease_out_back(clamp01(bl_u / 0.36), overshoot=1.8)
                lg_sz = int(218 * max(0.3, min(1.06, k)) * (1.0 + 0.03 * math.sin(t * 4.5)))
                cy_lg = 212
                for ri, rr in enumerate((146, 182)):
                    a0 = int(math.degrees(t * (1.8 if ri == 0 else -1.3)))
                    d.arc((W // 2 - rr, cy_lg - rr, W // 2 + rr, cy_lg + rr), start=a0, end=a0 + 115,
                          fill=(251, 191, 36, 190) if ri == 0 else (52, 211, 153, 175), width=5)
                base = paste_logo(base, logo, W // 2, cy_lg, lg_sz, shadow_c=(99, 102, 241, 185))
                d = ImageDraw.Draw(base)
                bt = "ClassPulse"
                f_br = font(F_PJS_8, 80)
                draw_shadow_text(d, (W - d.textlength(bt, font=f_br)) / 2, 356, bt, f_br, WHITE)
                pill(d, W // 2, 472, "FREE  •  CODE: 10-DEMO", font(F_MONO, 30),
                     bg=(15, 23, 42, 242), fg=(167, 243, 208, 255), outline=(52, 211, 153, 235), px=38, py=13)
                # Bouncy CTA pills visible immediately in beat 9/10!
                bp = int(6 * math.sin(t * 7.2))
                d.rounded_rectangle((78, 594 + bp, 514, 682 + bp), radius=44, fill=(251, 191, 36, 252), outline=WHITE, width=4)
                bkx, bky = 118, 622 + bp
                d.polygon([(bkx, bky), (bkx + 20, bky), (bkx + 20, bky + 30), (bkx + 10, bky + 21), (bkx, bky + 30)], fill=INK)
                d.text((156, 625 + bp), "SAVE FOR EXAMS", font=f_btn, fill=INK)
                d.rounded_rectangle((566, 594 - bp, 1002, 682 - bp), radius=44, fill=(124, 58, 237, 252), outline=WHITE, width=4)
                px0, py0 = 606, 638 - bp
                d.polygon([(px0, py0 - 12), (px0 + 25, py0), (px0, py0 + 12), (px0 + 7, py0)], fill=WHITE)
                d.text((646, 625 - bp), "SEND TO FRIEND", font=f_btn, fill=WHITE)
                ft = "classpulse-blond.vercel.app"
                d.text(((W - d.textlength(ft, font=font(F_MONO, 22))) / 2, 1828), ft, font=font(F_MONO, 22), fill=(226, 232, 240, 225))

        # NO TOP PROGRESS BAR — standing constraint!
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

    # Save 2x5 visual QA contact sheet (10 key moments across the 60s!)
    tw, th = 220, 391
    sheet = Image.new("RGB", (tw * 5 + 36, th * 2 + 68), (10, 12, 22))
    sd = ImageDraw.Draw(sheet)
    labels = [
        "0.5s Hook Slam", "3.5s 40p Trap", "S2 Science Bars", "S3 3-Step Loop", "S4 PDF Blast",
        "S5 Live Quiz", "S6 4x Reveal!", "S7 Mistake Lock", "S8 Exam Sync", "S10 Loop CTA"
    ]
    f_l = font(F_MONO, 15)
    for idx, im in enumerate(qa_thumbs):
        if im is None:
            continue
        r, c = divmod(idx, 5)
        x, y = 6 + c * (tw + 6), 26 + r * (th + 30)
        sheet.paste(im, (x, y))
        sd.text((x + 4, y - 20), labels[idx], font=f_l, fill=(226, 232, 240))
    sheet_path = ROOT / "contact-sheet-v5-2x5.jpg"
    sheet.save(sheet_path, quality=92)
    print(f"DONE! MP4 -> {out_mp4} ({out_mp4.stat().st_size / 1e6:.2f} MB) | SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    render()
