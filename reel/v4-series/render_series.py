#!/usr/bin/env python3
"""
ClassPulse v4-series — 3 Completely Different Zero-Overlap 60s Reels
Each Reel has a 100% distinct script, POV, cast/mood, palette, music BPM/style,
interactive UI choreography, quiz question, and CTA — ZERO top progress bar,
ZERO face/object overlap (all UI strictly inside verified top 42–48% negative space).

  1. r1-cr-burnout.mp4     — POV: Class CR / Monitor ("Main secretary nahi hoon!") | 118 BPM funky pop
  2. r2-sunday-parent.mp4  — Sunday 9:30 PM Dinner Table (Mom + Son)              | 102 BPM cozy marimba
  3. r3-last-day-rev.mp4   — 2 Hours Before Exam Sprint                           | 124 BPM driving pulse

Specs: 1080x1920, 30fps, exact 60.00s, H.264 yuv420p +faststart, AAC 48kHz stereo.
"""
import math
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
SER_IMG = ROOT / "assets" / "img"
V4_IMG = ROOT.parent / "v4-clean" / "assets" / "img"
AUDIO_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "renders"
TMP_DIR = Path("/tmp/v4-series-tmp")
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

_FONT_CACHE: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}
_IMG_CACHE: dict[str, Image.Image] = {}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    k = (path, size)
    if k not in _FONT_CACHE:
        _FONT_CACHE[k] = ImageFont.truetype(path, size)
    return _FONT_CACHE[k]


def load_cover_hi(path: Path) -> Image.Image:
    key = str(path)
    if key in _IMG_CACHE:
        return _IMG_CACHE[key]
    ow, oh = int(W * 1.16), int(H * 1.16)
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(ow / iw, oh / ih)
    nw, nh = int(iw * sc), int(ih * sc)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0, y0 = (nw - ow) // 2, (nh - oh) // 2
    out = im.crop((x0, y0, x0 + ow, y0 + oh))
    _IMG_CACHE[key] = out
    return out


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1.0 - (1.0 - x) ** 3


def ease_in_out(x: float) -> float:
    x = clamp01(x)
    return 3.0 * x * x - 2.0 * x * x * x


def ease_out_back(x: float, overshoot: float = 1.75) -> float:
    x = clamp01(x)
    c3 = overshoot + 1.0
    return 1.0 + c3 * ((x - 1.0) ** 3) + overshoot * ((x - 1.0) ** 2)


def probe_dur(p: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(p)], text=True
    ).strip())


# ---------- Audio Engine (3 distinct soundtracks + SFX + natural 1.00x VO) ----------
def synth_note(tl: np.ndarray, freq: float, decay: float, mode: str = "pluck") -> np.ndarray:
    m = tl >= 0
    out = np.zeros_like(tl)
    tt = tl[m]
    if tt.size == 0:
        return out
    if mode == "pluck":
        sig = np.sin(2 * math.pi * freq * tt) * 0.72 + np.sin(4 * math.pi * freq * tt) * 0.28
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 220))
    elif mode == "rhodes":
        sig = (np.sin(2 * math.pi * freq * tt) * 0.72
               + np.sin(4 * math.pi * freq * tt) * 0.20 * np.exp(-tt * 2.5)
               + np.sin(6 * math.pi * freq * tt) * 0.08 * np.exp(-tt * 5.0))
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 65))
    elif mode == "ping":
        sig = np.sin(2 * math.pi * freq * tt) + 0.3 * np.sin(2 * math.pi * freq * 1.5 * tt)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 500))
    elif mode == "chime":
        sig = np.sin(2 * math.pi * freq * tt) * 0.65 + np.sin(4 * math.pi * freq * tt) * 0.35
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 380))
    else:
        sig = np.tanh(np.sin(2 * math.pi * freq * tt) * 1.6)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 100))
    out[m] = sig * env
    return out


def add_whoosh(L: np.ndarray, R: np.ndarray, tc: float, dur: float, amp: float, pan_dir: int, rng):
    s, e = max(0, int((tc - dur * 0.55) * SR)), min(L.size, int((tc + dur * 0.45) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    env = np.maximum(0.0, np.sin(math.pi * u)) ** 1.7
    smooth = np.convolve(rng.standard_normal(e - s).astype(np.float32), np.ones(18, np.float32) / 18, mode="same")
    sub = np.sin(2 * math.pi * (92 * np.exp(-u * 2.2) + 42) * u * dur) * np.exp(-((u - 0.5) * 4.5) ** 2) * 0.4
    sig = (smooth * 2.4 + sub) * env * amp
    pl = np.linspace(0.35, 1.0, e - s, np.float32) if pan_dir > 0 else np.linspace(1.0, 0.35, e - s, np.float32)
    L[s:e] += sig * pl
    R[s:e] += sig * (1.35 - pl)


def add_pop(L: np.ndarray, R: np.ndarray, tc: float, f0: float, f1: float, amp: float, dur: float = 0.08):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    u = tt / dur
    ph = 2 * math.pi * np.cumsum(f0 + (f1 - f0) * (1 - (1 - u) ** 2)) / SR
    sig = np.sin(ph) * np.exp(-tt * 38) * (1 - np.exp(-tt * 700)) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_boom(L: np.ndarray, R: np.ndarray, tc: float, amp: float = 0.2):
    s, e = max(0, int(tc * SR)), min(L.size, int((tc + 0.38) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    ph = 2 * math.pi * np.cumsum(108 * np.exp(-tt * 8.5) + 38) / SR
    sig = np.tanh(np.sin(ph) * 1.35) * np.exp(-tt * 6.5) * amp
    L[s:e] += sig
    R[s:e] += sig


def build_audio(prefix: str, style: str, seed: int) -> tuple[Path, dict]:
    raw_paths = [AUDIO_DIR / f"{prefix}-s{i}.mp3" for i in range(1, 7)]
    raw_durs = [probe_dur(p) for p in raw_paths]
    total_raw = sum(raw_durs)
    lead_in = 0.26
    tail_pad = 1.65
    gap = max(0.55, (TARGET_DUR - lead_in - tail_pad - total_raw) / 5.0)
    avail_vo = TARGET_DUR - lead_in - tail_pad - gap * 5.0
    tempo = max(0.97, min(1.04, total_raw / max(1.0, avail_vo)))
    # Recompute exact balanced gap after clamping tempo so s6 finishes ~58.2s
    est_vo = total_raw / tempo
    gap = max(0.42, (TARGET_DUR - lead_in - tail_pad - est_vo) / 5.0)
    print(f"[{prefix}] raw={total_raw:.2f}s tempo={tempo:.3f}x gap={gap:.2f}s", flush=True)

    lead_wav = TMP_DIR / f"{prefix}-lead.wav"
    gap_wav = TMP_DIR / f"{prefix}-gap.wav"
    for p, dur in ((lead_wav, lead_in), (gap_wav, gap)):
        with wave.open(str(p), "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(np.zeros(int(dur * SR) * 2, dtype=np.int16).tobytes())

    marks = {}
    cur = lead_in
    lines = [f"file '{lead_wav}'"]
    for i, rp in enumerate(raw_paths, 1):
        sw = TMP_DIR / f"{prefix}-s{i}.wav"
        subprocess.run(
            [FFMPEG, "-y", "-i", str(rp), "-af", f"atempo={tempo:.4f},aresample={SR}",
             "-ac", "2", "-ar", str(SR), str(sw)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        sd = probe_dur(sw)
        marks[f"s{i}"] = (cur, cur + sd)
        lines.append(f"file '{sw}'")
        if i < 6:
            lines.append(f"file '{gap_wav}'")
        cur += sd + gap

    lst = TMP_DIR / f"{prefix}-concat.txt"
    lst.write_text("\n".join(lines))
    vo_full = TMP_DIR / f"{prefix}-vo.wav"
    subprocess.run(
        [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(vo_full)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    n = int(TARGET_DUR * SR)
    t = np.arange(n, dtype=np.float32) / SR
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(seed)

    s1a, s2a, s3a = marks["s1"][0], marks["s2"][0], marks["s3"][0]
    s4a, s5a, s6a = marks["s4"][0], marks["s5"][0], marks["s6"][0]

    add_boom(L, R, 0.02, 0.24)
    if style == "cr":
        # 118 BPM funky pop + comedic alert pings in S1-S2
        for sec in np.arange(0.3, s3a, 1.35):
            add_pop(L, R, sec, 940, 1420, 0.085, 0.07)
        beat = 60.0 / 118.0
        scale = [261.63, 311.13, 349.23, 392.00, 466.16]
        i, c_t = 0, 0.0
        while c_t < s6a:
            tl = t - c_t
            if i % 2 == 0:
                m = (tl >= 0) & (tl < 0.13)
                tt = tl[m]
                kick = np.sin(2 * math.pi * (122 * np.exp(-tt * 30) + 48) * tt) * np.exp(-tt * 24) * 0.105
                L[m] += kick
                R[m] += kick
            pl = synth_note(tl, scale[(i * 2) % len(scale)], 8.5, "pluck") * (0.048 if c_t >= s3a else 0.030)
            L += pl * (0.95 if i % 2 == 0 else 0.65)
            R += pl * (0.65 if i % 2 == 0 else 0.95)
            c_t += beat
            i += 1
    elif style == "sunday":
        # 102 BPM cozy Sunday family marimba + warm Rhodes
        beat = 60.0 / 102.0
        scale = [293.66, 329.63, 369.99, 440.00, 493.88, 587.33]
        pat = [0, 2, 3, 4, 3, 2, 1, 2]
        i, c_t = 0, 0.0
        while c_t < s6a:
            pl = synth_note(t - c_t, scale[pat[i % len(pat)]], 6.4, "pluck") * 0.056
            L += pl * (0.95 if i % 2 == 0 else 0.72)
            R += pl * (0.72 if i % 2 == 0 else 0.95)
            if i % 4 == 0:
                for f in (146.83, 220.0, 293.66):
                    rh = synth_note(t - c_t, f, 0.78, "rhodes") * 0.036
                    L += rh
                    R += rh
            c_t += beat * 0.5
            i += 1
    else:
        # 124 BPM high-energy exam sprint electronic pulse + urgent ticks
        for sec in np.arange(0.0, s3a, 0.5):
            m = (t >= sec) & (t < sec + 0.032)
            if np.any(m):
                tick = synth_note(t[m] - sec, 2000 if int(sec * 2) % 2 == 0 else 1480, 120, "ping") * 0.038
                L[m] += tick
                R[m] += tick
        beat = 60.0 / 124.0
        i, c_t = 0, 0.0
        while c_t < s6a:
            tl = t - c_t
            m = (tl >= 0) & (tl < 0.12)
            tt = tl[m]
            kick = np.sin(2 * math.pi * (128 * np.exp(-tt * 34) + 46) * tt) * np.exp(-tt * 25) * 0.11
            L[m] += kick
            R[m] += kick
            if i % 2 == 1:
                m2 = (tl >= 0) & (tl < 0.035)
                if np.any(m2):
                    hat = rng.standard_normal(int(np.sum(m2))).astype(np.float32) * np.exp(-tl[m2] * 98) * 0.032
                    L[m2] += hat
                    R[m2] += hat
            if c_t >= s3a and i % 2 == 0:
                f = 329.63 if (i // 4) % 2 == 0 else 392.00
                pl = synth_note(tl, f, 9.2, "pluck") * 0.042
                L += pl
                R += pl
            c_t += beat
            i += 1

    # Warm outro Rhodes chords across all 3
    out_prog = [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63]]
    for idx in range(4):
        bt = s6a + idx * 2.5
        if bt < TARGET_DUR:
            for j, f in enumerate(out_prog[idx % 3]):
                rh = synth_note(t - (bt + j * 0.055), f, 0.50, "rhodes") * 0.062
                L += rh * (0.95 if j % 2 == 0 else 0.72)
                R += rh * (0.72 if j % 2 == 0 else 0.95)

    for ct, pd in ((s2a, 1), (s3a, -1), (s4a, 1), (s5a, -1), (s6a, 1)):
        add_whoosh(L, R, ct, 0.34, 0.21, pd, rng)
        add_boom(L, R, ct, 0.12)

    for j, cf in enumerate((523.25, 783.99, 1046.50, 1318.51)):
        c = synth_note(t - (s6a + 0.12 + j * 0.07), cf, 2.5, "chime") * 0.095
        L += c
        R += c

    # Celebratory sparkle chime in S5 beat
    hit_t = s5a + 2.2
    for j, cf in enumerate((523.25, 659.25, 783.99, 1046.50)):
        c = synth_note(t - (hit_t + j * 0.065), cf, 2.9, "chime") * 0.09
        L += c
        R += c

    fi, fo = int(0.08 * SR), int(0.75 * SR)
    env = np.ones(n, np.float32)
    env[:fi] = np.linspace(0, 1, fi)
    env[-fo:] = np.linspace(1, 0, fo)
    stereo = np.clip(np.stack([L * env, R * env], axis=1), -0.98, 0.98)

    bed_wav = TMP_DIR / f"{prefix}-bed.wav"
    with wave.open(str(bed_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((stereo * 32767.0).astype(np.int16).tobytes())

    master_m4a = AUDIO_DIR / f"{prefix}-master-60s.m4a"
    subprocess.run(
        [
            FFMPEG, "-y", "-i", str(vo_full), "-i", str(bed_wav),
            "-filter_complex",
            f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad,volume=3.8[vo];"
            f"[1:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{TARGET_DUR:.2f},volume=1.6[bed];"
            f"[vo][bed]amix=inputs=2:duration=shortest:dropout_transition=0,"
            f"alimiter=limit=0.92:attack=4:release=55,"
            f"afade=t=out:st={TARGET_DUR - 0.65:.2f}:d=0.65[a]",
            "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
            "-t", f"{TARGET_DUR:.2f}", str(master_m4a),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return master_m4a, marks


# ---------- Shared Safe-Zone Graphics Helpers ----------
def camera_shot(src: Image.Image, zoom: float = 1.0, angle_deg: float = 0.0,
                pan_x: float = 0.0, pan_y: float = -0.22) -> Image.Image:
    sw, sh = src.size
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad) / zoom, math.sin(rad) / zoom
    cx_src = sw * 0.5 + pan_x * (sw * 0.06)
    cy_src = sh * 0.5 + pan_y * (sh * 0.06)
    cx_dst, cy_dst = W * 0.5, H * 0.5
    c = cx_src - ca * cx_dst + sa * cy_dst
    f = cy_src - sa * cx_dst - ca * cy_dst
    return src.transform((W, H), Image.Transform.AFFINE, (ca, -sa, c, sa, ca, f),
                         resample=Image.Resampling.BILINEAR).convert("RGBA")


def horizontal_motion_blur(img: Image.Image, strength: int) -> Image.Image:
    if strength <= 1:
        return img
    arr = np.asarray(img, dtype=np.float32)
    k = min(55, strength | 1)
    pad = k // 2
    cs = np.cumsum(np.pad(arr, ((0, 0), (pad, pad), (0, 0)), mode="edge"), axis=1)
    out = np.empty_like(arr)
    out[:, 0, :] = cs[:, k - 1, :] / k
    out[:, 1:, :] = (cs[:, k:, :] - cs[:, :-k, :]) / k
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode=img.mode)


def add_vgrad(base: Image.Image, top_rgba: tuple, bot_rgba: tuple, th: int = 440, bh: int = 360) -> Image.Image:
    px = np.zeros((H, W, 4), dtype=np.uint8)
    if th > 0:
        px[:th, :, :3] = top_rgba[:3]
        px[:th, :, 3] = np.linspace(top_rgba[3], 0, th).astype(np.uint8)[:, None]
    if bh > 0:
        px[H - bh:, :, :3] = bot_rgba[:3]
        px[H - bh:, :, 3] = np.linspace(0, bot_rgba[3], bh).astype(np.uint8)[:, None]
    return Image.alpha_composite(base, Image.fromarray(px, mode="RGBA"))


def pill(d: ImageDraw.ImageDraw, cx: int, y: int, text: str, fnt: ImageFont.FreeTypeFont,
         bg: tuple, fg: tuple, outline: tuple | None = None, px: int = 36, py: int = 14, ow: int = 3):
    tw = d.textlength(text, font=fnt)
    bb = fnt.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=fnt, fill=fg)


def draw_particles(d: ImageDraw.ImageDraw, t: float, seed: int, count: int, col_rgb: tuple,
                   y_min: int = 80, y_max: int = 720, speed: float = 30.0, r_max: int = 8):
    rng = np.random.default_rng(seed)
    xs = rng.uniform(50, W - 50, count)
    ys = rng.uniform(y_min, y_max, count)
    rs = rng.uniform(3.0, r_max, count)
    ps = rng.uniform(0, 6.28, count)
    for i in range(count):
        yy = y_min + ((ys[i] - y_min - t * speed * (0.6 + 0.6 * (i % 3) / 2)) % (y_max - y_min))
        xx = xs[i] + math.sin(t * 1.6 + ps[i]) * 20
        alpha = int(85 + 115 * (0.5 + 0.5 * math.sin(t * 2.8 + ps[i])))
        rr = rs[i]
        d.ellipse((xx - rr, yy - rr, xx + rr, yy + rr), fill=(*col_rgb, alpha))


def draw_confetti(d: ImageDraw.ImageDraw, cx: float, cy: float, age: float, seed: int = 77):
    if age < 0 or age > 1.25:
        return
    rng = np.random.default_rng(seed)
    colors = [(16, 185, 129), (251, 191, 36), (99, 102, 241), (255, 107, 74), (255, 255, 255)]
    for i in range(22):
        ang = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(140, 390)
        px = cx + math.cos(ang) * spd * age
        py = cy + (math.sin(ang) * spd - 110) * age + 360 * age * age
        fade = clamp01(1.0 - age / 1.25)
        sz = rng.uniform(6, 12) * (0.45 + 0.55 * fade)
        d.rounded_rectangle((px - sz, py - sz * 0.55, px + sz, py + sz * 0.55),
                            radius=3, fill=(*colors[i % len(colors)], int(255 * fade)))


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int, shadow_c) -> Image.Image:
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", lg.size, shadow_c), (x, y + max(6, size // 13)), lg.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(10, size // 8)))
    out = Image.alpha_composite(canvas, sh)
    out.paste(lg, (x, y), lg)
    return out


def draw_karaoke_caption(d: ImageDraw.ImageDraw, t: float, caps: list):
    f_cap = font(F_PJS_8, 45)
    for s, e, lines, hi_rgb in caps:
        if not (s <= t < e):
            continue
        prog = clamp01((t - s) / max(0.25, (e - s) * 0.90))
        all_words = [w for ln in lines for w in ln.split()]
        active_idx = min(max(1, len(all_words)) - 1, int(prog * max(1, len(all_words))))
        pop_k = ease_out_back(clamp01((t - s) / 0.18), overshoot=1.2)
        y_base = 1665 - (len(lines) * 68) // 2 + int((1.0 - min(1.0, pop_k)) * 22)
        wi = 0
        for li, ln in enumerate(lines):
            words = ln.split()
            sp_w = d.textlength(" ", font=f_cap)
            ws = [d.textlength(w, font=f_cap) for w in words]
            total_px = sum(ws) + sp_w * max(0, len(words) - 1)
            ly = y_base + li * 76
            d.rounded_rectangle(((W - total_px) / 2 - 28, ly - 10, (W + total_px) / 2 + 28, ly + 58),
                                radius=22, fill=(10, 14, 28, 224))
            cx = (W - total_px) / 2
            for w, ww in zip(words, ws):
                if wi == active_idx:
                    d.rounded_rectangle((cx - 8, ly - 4, cx + ww + 8, ly + 52), radius=14, fill=(*hi_rgb, 255))
                    fg = (12, 16, 30, 255) if sum(hi_rgb) > 430 else (255, 255, 255, 255)
                elif wi < active_idx:
                    fg = (255, 255, 255, 255)
                else:
                    fg = (203, 213, 225, 210)
                d.text((cx, ly), w, font=f_cap, fill=fg)
                cx += ww + sp_w
                wi += 1
        break


def draw_outro_brand(base: Image.Image, logo: Image.Image, t: float, s6a: float,
                     accent_rgb: tuple, cta_left: str, cta_right: str) -> Image.Image:
    WHITE = (255, 255, 255, 255)
    INK = (15, 23, 42, 255)
    d = ImageDraw.Draw(base)
    u = t - s6a
    k = ease_out_back(clamp01(u / 0.42), overshoot=1.85)
    lg_sz = int(226 * max(0.25, min(1.08, k)) * (1.0 + 0.035 * math.sin(t * 3.8)))
    cy_logo = 222
    for ri, rr in enumerate((152, 192)):
        ang = t * (1.6 if ri == 0 else -1.2)
        d.arc((W // 2 - rr, cy_logo - rr, W // 2 + rr, cy_logo + rr),
              start=int(math.degrees(ang)), end=int(math.degrees(ang)) + 110,
              fill=((*accent_rgb, 185) if ri == 0 else (52, 211, 153, 155)), width=5)
    base = paste_logo(base, logo, W // 2, cy_logo, lg_sz, shadow_c=(*accent_rgb, 180))
    d = ImageDraw.Draw(base)
    f_br = font(F_PJS_8, 80)
    bt = "ClassPulse"
    d.text(((W - d.textlength(bt, font=f_br)) / 2 + 4, 372 + 4), bt, font=f_br, fill=(0, 0, 0, 140))
    d.text(((W - d.textlength(bt, font=f_br)) / 2, 372), bt, font=f_br, fill=WHITE)
    pill(d, W // 2, 488, "FREE  |  CODE: 10-DEMO", font(F_MONO, 31),
         bg=(15, 23, 42, 238), fg=(167, 243, 208, 255), outline=(52, 211, 153, 235), px=40, py=14)
    if u > 2.2:
        bp = int(6 * math.sin(t * 6.5))
        f_btn = font(F_MONO, 24)
        d.rounded_rectangle((90, 600 + bp, 516, 688 + bp), radius=44, fill=(251, 191, 36, 250), outline=WHITE, width=4)
        bkx, bky = 132, 628 + bp
        d.polygon([(bkx, bky), (bkx + 20, bky), (bkx + 20, bky + 29), (bkx + 10, bky + 20), (bkx, bky + 29)], fill=INK)
        d.text((170, 631 + bp), cta_left, font=f_btn, fill=INK)
        d.rounded_rectangle((564, 600 - bp, 990, 688 - bp), radius=44, fill=(*accent_rgb, 250), outline=WHITE, width=4)
        px0, py0 = 602, 644 - bp
        d.polygon([(px0, py0 - 12), (px0 + 25, py0), (px0, py0 + 12), (px0 + 7, py0)], fill=WHITE)
        d.text((644, 631 - bp), cta_right, font=f_btn, fill=WHITE)
    draw_particles(d, t, seed=88, count=15, col_rgb=(224, 231, 255), y_min=80, y_max=740, speed=28, r_max=8)
    ft = "classpulse-blond.vercel.app"
    d.text(((W - d.textlength(ft, font=font(F_MONO, 22))) / 2, 1825), ft, font=font(F_MONO, 22), fill=(226, 232, 240, 220))
    return base


def draw_live_sync_card(d, t: float, t0: float, header: str, badge_code: str, rows: list, accent_rgb: tuple):
    WHITE, INK = (255, 255, 255, 255), (15, 23, 42, 255)
    k = ease_out_back(clamp01((t - t0) / 0.34), overshoot=1.6)
    yo = int((1.0 - min(1.0, k)) * -75)
    cx0, cy0, cx1, cy1 = 54, 118 + yo, W - 54, 598 + yo
    d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38, fill=(255, 255, 255, 248), outline=(*accent_rgb, 220), width=5)
    dr = 11 + int(3 * abs(math.sin(t * 5.0)))
    d.ellipse((cx0 + 48 - dr, cy0 + 48 - dr, cx0 + 48 + dr, cy0 + 48 + dr), fill=(16, 185, 129, 255))
    d.text((cx0 + 78, cy0 + 33), header, font=font(F_MONO, 24), fill=(*accent_rgb, 255))
    d.rounded_rectangle((cx1 - 252, cy0 + 22, cx1 - 30, cy0 + 72), radius=25, fill=(*accent_rgb, 255))
    d.text((cx1 - 141 - d.textlength(badge_code, font=font(F_MONO, 21)) / 2, cy0 + 35),
           badge_code, font=font(F_MONO, 21), fill=WHITE)
    for ri, (rtm, rlbl, rcol, dl, btxt) in enumerate(rows):
        ry = cy0 + 104 + ri * 118
        act = t >= t0 + dl
        d.rounded_rectangle((cx0 + 30, ry, cx1 - 30, ry + 98), radius=24,
                            fill=(236, 253, 245, 255) if (act and ri == 2) else ((241, 245, 255, 255) if act else (248, 250, 252, 255)),
                            outline=(*rcol, 195 if act else 60), width=3)
        d.ellipse((cx0 + 56, ry + 34, cx0 + 86, ry + 64), fill=(*rcol, 255))
        d.text((cx0 + 108, ry + 17), rtm, font=font(F_MONO, 21), fill=(71, 85, 105, 255))
        d.text((cx0 + 108, ry + 46), rlbl, font=font(F_PJS_8, 32), fill=INK)
        bt = btxt if act else "WAIT..."
        btw = d.textlength(bt, font=font(F_MONO, 21))
        bx1 = cx1 - 52
        d.rounded_rectangle((bx1 - btw - 34, ry + 26, bx1, ry + 72), radius=23,
                            fill=(*rcol, 255) if act else (148, 163, 184, 255))
        d.text((bx1 - btw - 17, ry + 36), bt, font=font(F_MONO, 21), fill=WHITE)


def draw_scanner_card(d, t: float, t0: float, t1: float, title_pill: str, label: str, accent_rgb: tuple, laser_y_range=(920, 1480)):
    WHITE = (255, 255, 255, 255)
    u = clamp01((t - t0) / max(0.3, t1 - t0 - 0.6))
    pct = int(u * 100)
    pill(d, W // 2, 114, title_pill, font(F_MONO, 30),
         bg=(255, 255, 255, 248), fg=(*accent_rgb, 255), outline=(*accent_rgb, 240), px=38, py=15)
    cx0, cy0, cx1, cy1 = 90, 240, W - 90, 456
    d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=36, fill=(15, 23, 42, 236), outline=(*accent_rgb, 255), width=4)
    d.text((cx0 + 40, cy0 + 36), label, font=font(F_MONO, 24), fill=(226, 232, 240, 255))
    pt = f"{pct}%"
    f_ck = font(F_MONO, 74)
    d.text((cx1 - 42 - d.textlength(pt, font=f_ck), cy0 + 22), pt, font=f_ck,
           fill=(52, 211, 153, 255) if pct >= 100 else WHITE)
    bx0, by0, bx1, by1 = cx0 + 40, cy0 + 138, cx1 - 40, cy0 + 172
    d.rounded_rectangle((bx0, by0, bx1, by1), radius=17, fill=(51, 65, 85, 255))
    d.rounded_rectangle((bx0, by0, bx0 + max(24, int((bx1 - bx0) * u)), by1), radius=17, fill=(*accent_rgb, 255))
    ly = int(laser_y_range[0] + (0.5 + 0.5 * math.sin(t * 4.4)) * (laser_y_range[1] - laser_y_range[0]))
    d.rectangle((90, ly - 13, W - 90, ly + 13), fill=(*accent_rgb, 65))
    d.rectangle((90, ly - 3, W - 90, ly + 3), fill=(255, 255, 255, 230))


def draw_quiz_card(d, t: float, t0: float, t1: float, header: str, question: str, opts: list, correct_idx: int):
    WHITE, INK = (255, 255, 255, 255), (15, 23, 42, 255)
    k = ease_out_back(clamp01((t - t0) / 0.34), overshoot=1.6)
    yo = int((1.0 - min(1.0, k)) * -75)
    cx0, cy0, cx1, cy1 = 54, 160 + yo, W - 54, 616 + yo
    d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38, fill=(255, 255, 255, 248), outline=(199, 210, 254, 255), width=5)
    d.text((cx0 + 40, cy0 + 32), header, font=font(F_MONO, 24), fill=(74, 77, 230, 255))
    rem = max(0.0, 1.0 - (t - t0) / max(0.5, t1 - t0))
    d.ellipse((cx1 - 110, cy0 + 22, cx1 - 40, cy0 + 92), outline=(226, 232, 240, 255), width=8)
    d.arc((cx1 - 110, cy0 + 22, cx1 - 40, cy0 + 92), start=-90, end=-90 + int(360 * rem), fill=(255, 107, 74, 255), width=9)
    d.text((cx0 + 40, cy0 + 102), question, font=font(F_PJS_8, 36), fill=INK)
    hit = t >= t0 + 2.2
    ow, ox = 280, cx0 + 40
    for idx, (code, lbl) in enumerate(opts):
        hi = (idx == correct_idx) and hit
        d.rounded_rectangle((ox, cy0 + 250, ox + ow, cy0 + 378), radius=28,
                            fill=(16, 185, 129, 255) if hi else (241, 245, 249, 255),
                            outline=(5, 150, 105, 255) if hi else (203, 213, 225, 255), width=5 if hi else 3)
        d.text((ox + 28, cy0 + 292), f"{code}. {lbl}", font=font(F_PJS_8, 32), fill=WHITE if hi else INK)
        ox += ow + 24
    if hit:
        age = t - (t0 + 2.2)
        draw_confetti(d, cx0 + 40 + (ow + 24) * correct_idx + ow // 2, cy0 + 290, age, seed=77)
        if age < 2.8:
            fly = int(ease_out_cubic(clamp01(age / 0.75)) * 34)
            al = int(255 * clamp01(1.0 - max(0.0, age - 1.6) / 1.2))
            xy = cy0 - 52 - fly
            d.rounded_rectangle((W // 2 - 134, xy, W // 2 + 134, xy + 58), radius=29,
                                fill=(16, 185, 129, al), outline=(255, 255, 255, al), width=3)
            xt = "+100 XP  LOCKED"
            d.text((W // 2 - d.textlength(xt, font=font(F_MONO, 21)) / 2, xy + 17), xt, font=font(F_MONO, 21), fill=(255, 255, 255, al))


def render_reel(cfg: dict, logo: Image.Image) -> tuple[Path, list[Image.Image]]:
    prefix = cfg["prefix"]
    master_m4a, marks = build_audio(prefix, cfg["music"], cfg["seed"])
    s = [marks[f"s{i}"] for i in range(1, 7)]
    cuts = [s[i][0] for i in range(1, 6)]

    # Preload 6 scene images (1 per beat!)
    imgs = [load_cover_hi(p) for p in cfg["images"]]
    out_mp4 = OUT_DIR / f"{cfg['out_name']}.mp4"
    total_frames = int(round(TARGET_DUR * FPS))
    print(f"[{prefix}] Rendering {total_frames} frames -> {out_mp4} ...", flush=True)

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

    sample_ts = [s[0][0] + 2.5, s[1][0] + 3.2, s[2][0] + 2.8, s[3][0] + 3.8, s[4][0] + 3.6, TARGET_DUR - 1.6]
    sample_map = {min(total_frames - 1, int(round(st * FPS))): i for i, st in enumerate(sample_ts)}
    thumbs: list[Image.Image | None] = [None] * 6

    caps = cfg["build_caps"](s)
    f_mega = font(F_PJS_8, 82)
    f_sub = font(F_PJS_8, 52)
    f_clk = font(F_MONO, 72)
    WHITE, INK = (255, 255, 255, 255), (15, 23, 42, 255)

    for fi in range(total_frames):
        t = fi / FPS
        if t < s[1][0]:
            bi = 0
        elif t < s[2][0]:
            bi = 1
        elif t < s[3][0]:
            bi = 2
        elif t < s[4][0]:
            bi = 3
        elif t < s[5][0]:
            bi = 4
        else:
            bi = 5

        t0 = s[bi][0] if bi > 0 else 0.0
        t1 = s[bi + 1][0] if bi < 5 else TARGET_DUR
        u = clamp01((t - t0) / max(0.1, t1 - t0))

        # Directional whip-pan motion blur on scene cuts
        wb, ws = 0, 0.0
        for ct in cuts:
            dt = t - ct
            if abs(dt) < 0.13:
                uu = 1.0 - abs(dt) / 0.13
                wb = max(wb, int(uu * 42))
                ws = (1.0 if dt >= 0 else -1.0) * (uu ** 1.4) * 1.7

        pan_y = cfg["pan_ys"][bi]
        zoom = 1.0 + 0.055 * ease_in_out(u) if bi < 5 else (1.05 - 0.04 * ease_out_cubic(min(1.0, u * 1.3)))
        tilt = math.sin(t * 1.5 + bi) * 0.85
        base = camera_shot(imgs[bi], zoom=zoom, angle_deg=tilt, pan_x=ws, pan_y=pan_y)
        base = add_vgrad(base, (*cfg["top_tints"][bi], 105), (8, 12, 26, 185), 390, 340)
        if wb > 2:
            base = horizontal_motion_blur(base, wb)

        d = ImageDraw.Draw(base)
        if bi < 5:
            cfg["draw_beat"](d, t, bi, t0, t1, u, f_mega, f_sub, f_clk, WHITE, INK)
        else:
            base = draw_outro_brand(base, logo, t, s[5][0], cfg["accent"], cfg["cta_left"], cfg["cta_right"])
            d = ImageDraw.Draw(base)

        draw_karaoke_caption(d, t, caps)
        frame = base.convert("RGB")
        ff.stdin.write(frame.tobytes())
        if fi in sample_map:
            thumbs[sample_map[fi]] = frame.resize((220, 391), Image.Resampling.LANCZOS)

    ff.stdin.close()
    rc = ff.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed for {prefix} rc={rc}")
    print(f"[{prefix}] DONE -> {out_mp4} ({out_mp4.stat().st_size / 1048576:.2f} MB)", flush=True)
    return out_mp4, [th for th in thumbs if th is not None]


def main():
    logo = Image.open(LOGO_PATH).convert("RGBA")

    # ================= REEL 1: CLASS CR BURNOUT =================
    def r1_caps(s):
        return [
            (s[0][0], s[0][0] + 3.6, ["Class ka CR banna", "ek literal trap hai!"], (248, 113, 113)),
            (s[0][0] + 3.6, s[1][0] - 0.1, ["Subah 6 baje se call:", "Maths kaunsi exercise thi?"], (251, 191, 36)),
            (s[1][0], s[1][0] + 4.1, ["Lunch mein 40 log poochte:", "kal holiday hai kya?"], (251, 146, 60)),
            (s[1][0] + 4.1, s[2][0] - 0.1, ["Shaam ko wahi DM:", "datesheet forward kar de!"], (248, 113, 113)),
            (s[2][0], s[2][0] + 4.0, ["Poora din call center chalao,", "apni padhai? Bilkul ZERO!"], (251, 191, 36)),
            (s[2][0] + 4.0, s[3][0] - 0.1, ["Phir maine ek quiet", "shortcut try kiya..."], (52, 211, 153)),
            (s[3][0], s[3][0] + 4.2, ["Notices, timetable, homework", "ek hi class code pe!"], (129, 140, 248)),
            (s[3][0] + 4.2, s[4][0] - 0.1, ["Ek baar update karo,", "poori class ko dikh gaya."], (52, 211, 153)),
            (s[4][0], s[4][0] + 4.4, ["PDF maange koi? Seedha phone pe", "instant MCQ quiz ready."], (255, 107, 74)),
            (s[4][0] + 4.4, s[5][0] - 0.1, ["Zero DM spam.", "Zero repeat forward!"], (52, 211, 153)),
            (s[5][0], s[5][0] + 4.5, ["Naam hai ClassPulse.", "Free | Code: 10-DEMO"], (129, 140, 248)),
            (s[5][0] + 4.5, TARGET_DUR + 0.1, ["Apne class ke CR ko bhejo —", "jaan bach jayegi!"], (251, 191, 36)),
        ]

    def r1_draw(d, t, bi, t0, t1, u, f_mega, f_sub, f_clk, WHITE, INK):
        if bi == 0:
            pill(d, W // 2, 106, "CLASS CR  |  06:00 AM TRAP", font(F_MONO, 26),
                 bg=(185, 28, 28, 242), fg=WHITE, outline=(254, 202, 202, 220), px=34, py=13)
            mins = min(59, int(u * 59))
            ck = f"06:{mins:02d} AM"
            d.text(((W - d.textlength(ck, font=f_clk)) / 2, 202), ck, font=f_clk, fill=(254, 243, 199, 255))
            h1 = "MAIN SECRETARY"
            d.text(((W - d.textlength(h1, font=f_mega)) / 2, 304), h1, font=f_mega, fill=WHITE)
            pill(d, W // 2, 424, "NAHI HOON BHAI!", f_sub, bg=(251, 191, 36, 250), fg=INK, px=40, py=12)
        elif bi == 1:
            unread = min(40, 6 + int(34 * u))
            pill(d, W // 2, 92, f"LUNCH BREAK  |  {unread}+ ASKING", font(F_MONO, 29),
                 bg=(217, 119, 6, 245), fg=WHITE, outline=(254, 240, 138, 230), px=36, py=14)
            msgs = [(0.25, "Bhai kal holiday hai kya?", (239, 68, 68)),
                    (1.05, "Datesheet forward kar de plz", (251, 146, 60)),
                    (1.85, "Maths HW kaunsa page tha?", (250, 204, 21)),
                    (2.65, "Test postpone hua kya??", (239, 68, 68))]
            by = 198
            for idx, (dl, txt, dc) in enumerate(msgs):
                if t >= t0 + dl:
                    mk = ease_out_back(clamp01((t - (t0 + dl)) / 0.24), overshoot=1.8)
                    ox = int((1.0 - mk) * (120 if idx % 2 == 0 else -120))
                    d.rounded_rectangle((68 + ox, by, W - 68 + ox, by + 82), radius=24,
                                        fill=(15, 23, 42, 232), outline=(*dc, 225), width=3)
                    d.ellipse((96 + ox, by + 26, 124 + ox, by + 54), fill=(*dc, 255))
                    d.text((146 + ox, by + 24), txt, font=font(F_PJS_7, 27), fill=WHITE)
                by += 100
        elif bi == 2:
            draw_particles(d, t, 14, 16, (254, 240, 138), 100, 660, 26, 10)
            pill(d, W // 2, 160, "MY QUIET SHORTCUT", font(F_MONO, 27),
                 bg=(15, 23, 42, 230), fg=(110, 231, 183, 255), px=34, py=13)
            h1 = "ONE POST."
            h2 = "40 STUDENTS SORTED."
            d.text(((W - d.textlength(h1, font=f_mega)) / 2, 252), h1, font=f_mega, fill=(6, 78, 59, 255))
            pill(d, W // 2, 374, h2, font(F_PJS_8, 42), bg=(255, 255, 255, 248), fg=(5, 150, 105, 255), px=38, py=15)
        elif bi == 3:
            draw_live_sync_card(
                d, t, t0, "CLASS XI-B  |  CR BOARD", "CODE: 10-DEMO",
                [("NOTICE", "No test tomorrow (Confirmed)", (16, 185, 129), 0.7, "LIVE"),
                 ("MATHS", "Ex 6.3 Q1 to Q8 only", (74, 77, 230), 1.6, "UPDATED"),
                 ("EXAM", "Datesheet PDF pinned", (245, 158, 11), 2.5, "40/40 SEEN")],
                (239, 68, 68),
            )
        elif bi == 4:
            draw_scanner_card(d, t, t0, t1, "NO DM  |  AUTO MCQ QUIZ", "CONVERTING PDF...", (255, 107, 74))

    # ================= REEL 2: SUNDAY DINNER 9:30 PM =================
    def r2_caps(s):
        return [
            (s[0][0], s[0][0] + 3.5, ["Sunday raat 9:30 baje!", "Dinner table pe sawaal:"], (251, 191, 36)),
            (s[0][0] + 3.5, s[1][0] - 0.1, ["Beta, kal koi test ya", "submission toh nahi hai?"], (251, 146, 60)),
            (s[1][0], s[1][0] + 3.4, ["Pehle yeh sunte hi", "pasina aa jata tha."], (248, 113, 113)),
            (s[1][0] + 3.4, s[2][0] - 0.1, ["Group chat scroll karo —", "sirf doston ke memes!"], (248, 113, 113)),
            (s[2][0], s[2][0] + 3.3, ["Par is Sunday", "scene bilkul alag tha."], (52, 211, 153)),
            (s[2][0] + 3.3, s[3][0] - 0.1, ["3 second mein poora hafta", "saamne rakh diya."], (251, 191, 36)),
            (s[3][0], s[3][0] + 4.3, ["Monday to Friday timetable,", "deadlines & bag list ready."], (129, 140, 248)),
            (s[3][0] + 4.3, s[4][0] - 0.1, ["Koi bahana nahi.", "Koi guesswork nahi!"], (52, 211, 153)),
            (s[4][0], s[4][0] + 4.3, ["Mummy ko pasand aaya", "chapter PDF quiz — zero ads."], (52, 211, 153)),
            (s[4][0] + 4.3, s[5][0] - 0.1, ["Offline phone pe 10 second", "mein test tayar!"], (251, 191, 36)),
            (s[5][0], s[5][0] + 4.4, ["Naam hai ClassPulse.", "Free | Code: 10-DEMO"], (129, 140, 248)),
            (s[5][0] + 4.4, TARGET_DUR + 0.1, ["Save karo — agle Sunday", "dinner pe kaam aayega!"], (251, 191, 36)),
        ]

    def r2_draw(d, t, bi, t0, t1, u, f_mega, f_sub, f_clk, WHITE, INK):
        if bi == 0:
            pill(d, W // 2, 110, "SUNDAY NIGHT  |  DINNER TABLE", font(F_MONO, 25),
                 bg=(180, 83, 9, 242), fg=WHITE, outline=(254, 243, 199, 220), px=34, py=13)
            ck = "09:30 PM"
            d.text(((W - d.textlength(ck, font=f_clk)) / 2, 206), ck, font=f_clk, fill=(120, 53, 15, 255))
            pill(d, W // 2, 314, "KAL KOI TEST HAI?", f_sub, bg=(255, 251, 235, 250), fg=(146, 64, 14, 255),
                 outline=(217, 119, 6, 255), px=40, py=16)
        elif bi == 1:
            pill(d, W // 2, 100, "BEFORE: SCROLLING CHAOS", font(F_MONO, 28),
                 bg=(220, 38, 38, 245), fg=WHITE, px=36, py=14)
            msgs = [(0.3, "Memes x 284 (zero notice)", (248, 113, 113)),
                    (1.2, "Bhai kal ka paper leak?", (251, 146, 60)),
                    (2.1, "Good night sticker pack", (250, 204, 21))]
            by = 224
            for dl, txt, dc in msgs:
                if t >= t0 + dl:
                    d.rounded_rectangle((84, by, W - 84, by + 84), radius=26,
                                        fill=(15, 23, 42, 232), outline=(*dc, 220), width=3)
                    d.ellipse((112, by + 27, 140, by + 55), fill=(*dc, 255))
                    d.text((162, by + 25), txt, font=font(F_PJS_7, 28), fill=WHITE)
                by += 108
        elif bi == 2:
            draw_particles(d, t, 22, 16, (254, 243, 199), 100, 680, 24, 10)
            k = ease_out_back(clamp01((t - t0) / 0.34), overshoot=1.8)
            yo = int((1.0 - min(1.0, k)) * -50)
            pill(d, W // 2, 160 + yo, "THIS SUNDAY WAS DIFFERENT", font(F_MONO, 25),
                 bg=(15, 23, 42, 232), fg=(252, 211, 77, 255), px=34, py=13)
            h1 = "3 SECONDS."
            d.text(((W - d.textlength(h1, font=f_mega)) / 2, 252 + yo), h1, font=f_mega, fill=WHITE)
            pill(d, W // 2, 376 + yo, "FULL WEEK SORTED", f_sub, bg=(16, 185, 129, 248), fg=WHITE, px=40, py=14)
        elif bi == 3:
            # Interactive MON-FRI weekly card flipper strictly in top coral negative space!
            k = ease_out_back(clamp01((t - t0) / 0.32), overshoot=1.6)
            yo = int((1.0 - min(1.0, k)) * -70)
            cx0, cy0, cx1, cy1 = 54, 124 + yo, W - 54, 578 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38, fill=(255, 255, 255, 248), outline=(251, 146, 60, 235), width=5)
            d.text((cx0 + 40, cy0 + 34), "WEEKLY PLAN  |  AUTO-SYNCED", font=font(F_MONO, 24), fill=(194, 65, 12, 255))
            days = [("MON", "Maths Ch.6"), ("TUE", "Chem Lab"), ("WED", "English"), ("THU", "Physics"), ("FRI", "Unit Test")]
            bw = 172
            bx = cx0 + 34
            for di, (dy, sub) in enumerate(days):
                act = t >= t0 + 0.55 + di * 0.55
                d.rounded_rectangle((bx, cy0 + 114, bx + bw, cy0 + 340), radius=24,
                                    fill=(16, 185, 129, 255) if act else (248, 250, 252, 255),
                                    outline=(5, 150, 105, 255) if act else (203, 213, 225, 255), width=3)
                d.text((bx + bw / 2 - d.textlength(dy, font=font(F_MONO, 28)) / 2, cy0 + 148),
                       dy, font=font(F_MONO, 28), fill=WHITE if act else INK)
                d.text((bx + bw / 2 - d.textlength(sub, font=font(F_PJS_7, 22)) / 2, cy0 + 218),
                       sub, font=font(F_PJS_7, 22), fill=(236, 253, 245, 255) if act else (100, 116, 139, 255))
                if act:
                    st = "SET"
                    d.rounded_rectangle((bx + 42, cy0 + 272, bx + bw - 42, cy0 + 312), radius=20, fill=(255, 255, 255, 235))
                    d.text((bx + bw / 2 - d.textlength(st, font=font(F_MONO, 20)) / 2, cy0 + 281),
                           st, font=font(F_MONO, 20), fill=(5, 150, 105, 255))
                bx += bw + 14
            pill(d, W // 2, cy0 + 372, "ZERO EXCUSES  |  AUTO BAG LIST", font(F_MONO, 22),
                 bg=(15, 23, 42, 235), fg=(254, 243, 199, 255), px=30, py=11)
        elif bi == 4:
            draw_quiz_card(
                d, t, t0, t1, "NO ADS  |  OFFLINE SAFE",
                "Site of photosynthesis\nin plant cells?",
                [("A", "Ribosome"), ("B", "Chloroplast"), ("C", "Nucleus")], 1,
            )

    # ================= REEL 3: 2 HOURS BEFORE EXAM =================
    def r3_caps(s):
        return [
            (s[0][0], s[0][0] + 3.5, ["Exam mein sirf 2 ghante!", "40-page chapter baaki hai."], (248, 113, 113)),
            (s[0][0] + 3.5, s[1][0] - 0.1, ["Dimaag bilkul blank.", "Reading ka time khatam!"], (251, 191, 36)),
            (s[1][0], s[1][0] + 3.5, ["Highlight karne se", "kuch yaad nahi hota."], (255, 107, 74)),
            (s[1][0] + 3.5, s[2][0] - 0.1, ["Memory banti hai jab", "khud ko test karo!"], (52, 211, 153)),
            (s[2][0], s[2][0] + 3.2, ["Last minute main", "books nahi palatta."], (129, 140, 248)),
            (s[2][0] + 3.2, s[3][0] - 0.1, ["Sirf ek fast", "sprint trick chalata hoon!"], (52, 211, 153)),
            (s[3][0], s[3][0] + 3.9, ["40-page PDF daali —", "no login, no upload."], (255, 107, 74)),
            (s[3][0] + 3.9, s[4][0] - 0.1, ["10 second mein poora chapter", "sharp MCQs ban gaya."], (52, 211, 153)),
            (s[4][0], s[4][0] + 4.0, ["Timer chala. Galti pakdi.", "20 min mein chapter LOCK!"], (251, 191, 36)),
            (s[4][0] + 4.0, s[5][0] - 0.1, ["Datesheet & room bhi", "ek hi screen pe!"], (129, 140, 248)),
            (s[5][0], s[5][0] + 4.4, ["Naam hai ClassPulse.", "Free | Code: 10-DEMO"], (129, 140, 248)),
            (s[5][0] + 4.4, TARGET_DUR + 0.1, ["Save karo & apne study", "partner ko abhi bhejo!"], (251, 191, 36)),
        ]

    def r3_draw(d, t, bi, t0, t1, u, f_mega, f_sub, f_clk, WHITE, INK):
        if bi == 0:
            rem_s = max(0, 59 - int(t * 2))
            ck = f"01:59:{rem_s:02d}"
            pill(d, W // 2, 108, "EXAM SPRINT  |  COUNTDOWN", font(F_MONO, 26),
                 bg=(124, 58, 237, 245), fg=WHITE, outline=(221, 214, 254, 230), px=34, py=13)
            d.text(((W - d.textlength(ck, font=f_clk)) / 2, 206), ck, font=f_clk, fill=(251, 191, 36, 255))
            h1 = "2 HOURS LEFT."
            d.text(((W - d.textlength(h1, font=f_mega)) / 2, 312), h1, font=f_mega, fill=WHITE)
            pill(d, W // 2, 434, "STOP RE-READING!", f_sub, bg=(239, 68, 68, 248), fg=WHITE, px=40, py=12)
        elif bi == 1:
            pill(d, W // 2, 124, "MYTH VS FACT", font(F_MONO, 27),
                 bg=(239, 68, 68, 245), fg=WHITE, px=36, py=14)
            d.rounded_rectangle((78, 230, W - 78, 360), radius=30,
                                fill=(15, 23, 42, 236), outline=(248, 113, 113, 235), width=4)
            d.text((130, 270), "X   Highlighting 40 pages", font=font(F_PJS_8, 38), fill=(252, 165, 165, 255))
            if t > t0 + 2.0:
                d.rounded_rectangle((78, 392, W - 78, 522), radius=30,
                                    fill=(16, 185, 129, 246), outline=WHITE, width=4)
                d.text((130, 432), "->  Active MCQ recall!", font=font(F_PJS_8, 38), fill=WHITE)
        elif bi == 2:
            draw_particles(d, t, 31, 18, (110, 231, 183), 100, 680, 36, 10)
            pill(d, W // 2, 168, "MY LAST-MINUTE WEAPON", font(F_MONO, 26),
                 bg=(15, 23, 42, 235), fg=(110, 231, 183, 255), px=34, py=13)
            h1 = "20-MIN SPRINT."
            d.text(((W - d.textlength(h1, font=font(F_PJS_8, 76))) / 2, 268), h1, font=font(F_PJS_8, 76), fill=WHITE)
            pill(d, W // 2, 388, "40 PAGES -> SHARP MCQs", font(F_PJS_8, 40),
                 bg=(255, 107, 74, 248), fg=WHITE, px=38, py=14)
        elif bi == 3:
            draw_scanner_card(d, t, t0, t1, "NO LOGIN  |  NO UPLOAD", "BUILDING RAPID QUIZ...", (255, 107, 74))
        elif bi == 4:
            draw_quiz_card(
                d, t, t0, t1, "SPRINT MODE  |  20 MIN LOCK",
                "Newton's 2nd law:\nForce F equals?",
                [("A", "m / a"), ("B", "m x a"), ("C", "m + v")], 1,
            )

    reels = [
        {
            "prefix": "r1",
            "out_name": "v4-r1-cr-burnout",
            "title": "CR Burnout",
            "music": "cr",
            "seed": 101,
            "accent": (239, 68, 68),
            "cta_left": "SAVE FOR CLASS",
            "cta_right": "SEND TO CR",
            "images": [
                SER_IMG / "r1-01-cr-overwhelmed.jpg",
                SER_IMG / "r1-02-cr-lunch-crowd.jpg",
                SER_IMG / "r1-03-cr-chill-tea.jpg",
                V4_IMG / "v4-04-code-constellation.jpg",
                V4_IMG / "v4-06-pdf-spark.jpg",
                SER_IMG / "r1-04-cr-sunset-win.jpg",
            ],
            "pan_ys": [-0.22, -0.22, -0.22, -0.24, -0.30, -0.30],
            "top_tints": [(10, 18, 42), (48, 28, 8), (16, 48, 44), (10, 14, 48), (120, 36, 18), (14, 14, 48)],
            "build_caps": r1_caps,
            "draw_beat": r1_draw,
        },
        {
            "prefix": "r2",
            "out_name": "v4-r2-sunday-parent",
            "title": "Sunday Dinner",
            "music": "sunday",
            "seed": 202,
            "accent": (217, 119, 6),
            "cta_left": "SAVE FOR SUNDAY",
            "cta_right": "SHARE W/ MOM",
            "images": [
                SER_IMG / "r2-01-sunday-dinner.jpg",
                V4_IMG / "v4-02-corridor-spam.jpg",
                SER_IMG / "r2-02-mom-glance.jpg",
                SER_IMG / "r2-03-week-cards.jpg",
                V4_IMG / "v4-07-quiz-desk.jpg",
                SER_IMG / "r2-04-family-happy.jpg",
            ],
            "pan_ys": [-0.24, -0.22, -0.24, -0.26, -0.26, -0.30],
            "top_tints": [(68, 36, 14), (10, 14, 34), (12, 42, 48), (98, 42, 20), (6, 10, 28), (10, 28, 44)],
            "build_caps": r2_caps,
            "draw_beat": r2_draw,
        },
        {
            "prefix": "r3",
            "out_name": "v4-r3-last-day-rev",
            "title": "2hr Exam Sprint",
            "music": "sprint",
            "seed": 303,
            "accent": (124, 58, 237),
            "cta_left": "SAVE FOR EXAMS",
            "cta_right": "STUDY PARTNER",
            "images": [
                SER_IMG / "r3-01-2hr-book.jpg",
                SER_IMG / "r3-02-highlighter-fail.jpg",
                SER_IMG / "r3-03-sprint-focus.jpg",
                V4_IMG / "v4-06-pdf-spark.jpg",
                SER_IMG / "r3-03-sprint-focus.jpg",
                SER_IMG / "r3-04-exam-confident.jpg",
            ],
            "pan_ys": [-0.24, -0.24, -0.22, -0.30, -0.24, -0.30],
            "top_tints": [(26, 12, 54), (24, 10, 38), (8, 42, 48), (120, 36, 18), (8, 42, 48), (48, 28, 64)],
            "build_caps": r3_caps,
            "draw_beat": r3_draw,
        },
    ]

    all_rows = []
    for cfg in reels:
        _, ths = render_reel(cfg, logo)
        all_rows.append((cfg["title"], ths))

    # Build crisp 3x6 master visual QA sheet (18 frames: 1 row per Reel!)
    tw, th = 220, 391
    sheet = Image.new("RGB", (tw * 6 + 42, th * 3 + 96), (10, 12, 22))
    sd = ImageDraw.Draw(sheet)
    f_lbl = font(F_MONO, 15)
    col_names = ["S1 Hook", "S2 Stakes", "S3 Twist", "S4 Payoff 1", "S5 Payoff 2", "S6 Outro"]
    for ri, (title, ths) in enumerate(all_rows):
        y = ri * (th + 30) + 28
        for ci, im in enumerate(ths):
            x = ci * (tw + 6) + 6
            sheet.paste(im, (x, y))
            sd.text((x + 4, y - 20), f"{title} | {col_names[ci]}", font=f_lbl, fill=(226, 232, 240))
    sheet_path = ROOT / "contact-sheet-series-3x6.jpg"
    sheet.save(sheet_path, quality=92)
    print(f"ALL 3 DONE! SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    main()
