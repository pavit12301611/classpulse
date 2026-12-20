#!/usr/bin/env python3
"""
ClassPulse v4 — ZERO-OVERLAP 60s Pixar-Clay Cinema Reel
Built on brand-new script ("THE 7:55 AM TEST") + 8 brand-new safe-zone 9:16 claymation frames:
  - Every UI object, card, bubble, logo & CTA sits STRICTLY inside reserved negative space ABOVE
    every character's head & hero objects (zero face overlap, zero eye overlap, zero clutter!).
  - Natural ~1.00x unhurried voice-01 Hinglish narration (54.38s raw inside exact 60.00s).
  - NO top progress bar.
  - Subpixel Higgsfield-style camera choreography (gentle face-safe Dolly, Tilt, Whip-Pan blur,
    Snorricam micro-shake, Golden Bokeh, Laser Scan, Bullet-Time Quiz, Seamless Loop).
  - Interactive animated UI: ticking 7:55->8:00 AM alarm, unread counter 12->318+, live energy
    orbs syncing 4 phones, auto-ticking 9:00 PM bag checklist (0/3->3/3), PDF scanner (0%->100%),
    live MCQ tap -> B. sp² emerald burst + confetti + +100 XP, breathing 3D clay logo + vector
    SAVE/SEND chips, word-by-word karaoke captions, and procedural stereo SFX.
Specs: 1080x1920, 30fps, exact 60.00s, H.264 yuv420p +faststart, AAC 48kHz stereo.
"""
import math
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
IMG_DIR = ROOT / "assets" / "img"
AUDIO_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "renders"
TMP_DIR = Path("/tmp/v4-60s-tmp")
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


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    key = (path, size)
    if key not in _FONT_CACHE:
        _FONT_CACHE[key] = ImageFont.truetype(path, size)
    return _FONT_CACHE[key]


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


# ---------- Audio: natural ~1.00x VO + 4-act evolving soundtrack + cinema SFX ----------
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
        sig = np.tanh(np.sin(2 * math.pi * freq * tt) * 1.65)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 100))
    out[m] = sig * env
    return out


def add_whoosh(L: np.ndarray, R: np.ndarray, tc: float, dur: float, amp: float,
               pan_dir: int, rng: np.random.Generator):
    s = max(0, int((tc - dur * 0.55) * SR))
    e = min(L.size, int((tc + dur * 0.45) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    env = np.maximum(0.0, np.sin(math.pi * u)) ** 1.7
    noise = rng.standard_normal(e - s).astype(np.float32)
    k = 18
    smooth = np.convolve(noise, np.ones(k, dtype=np.float32) / k, mode="same")
    sub = np.sin(2 * math.pi * (92.0 * np.exp(-u * 2.2) + 42.0) * u * dur) * np.exp(-((u - 0.5) * 4.5) ** 2) * 0.42
    sig = (smooth * 2.5 + sub) * env * amp
    pl = np.linspace(0.35, 1.0, e - s, dtype=np.float32) if pan_dir > 0 else np.linspace(1.0, 0.35, e - s, dtype=np.float32)
    pr = 1.35 - pl
    L[s:e] += sig * pl
    R[s:e] += sig * pr


def add_pop(L: np.ndarray, R: np.ndarray, tc: float, f0: float, f1: float, amp: float, dur: float = 0.08):
    s = max(0, int(tc * SR))
    e = min(L.size, int((tc + dur) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    u = tt / dur
    freq = f0 + (f1 - f0) * (1.0 - (1.0 - u) ** 2)
    ph = 2.0 * math.pi * np.cumsum(freq) / SR
    sig = np.sin(ph) * np.exp(-tt * 38.0) * (1.0 - np.exp(-tt * 700.0)) * amp
    L[s:e] += sig
    R[s:e] += sig


def add_sub_boom(L: np.ndarray, R: np.ndarray, tc: float, amp: float = 0.22):
    s = max(0, int(tc * SR))
    e = min(L.size, int((tc + 0.40) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    freq = 108.0 * np.exp(-tt * 8.5) + 38.0
    ph = 2.0 * math.pi * np.cumsum(freq) / SR
    sig = np.tanh(np.sin(ph) * 1.35) * np.exp(-tt * 6.5) * amp
    L[s:e] += sig
    R[s:e] += sig


def build_audio_and_marks() -> tuple[Path, dict]:
    seg_names = ["s1-hook", "s2-stakes", "s3-twist", "s4-bag", "s5-pdf", "s6-outro"]
    raw_paths = [AUDIO_DIR / f"{nm}.mp3" for nm in seg_names]
    raw_durs = [probe_dur(p) for p in raw_paths]
    total_raw = sum(raw_durs)
    # Keep natural human pacing! Only gentle trim/space so 6 clips sit across 58.6s with natural pauses
    gap = 0.52
    lead_in = 0.28
    avail_vo = TARGET_DUR - lead_in - 1.45 - gap * (len(seg_names) - 1)
    tempo = max(0.96, min(1.06, total_raw / avail_vo))
    print(f"raw_vo={total_raw:.2f}s -> natural tempo={tempo:.3f}x -> gap={gap:.2f}s", flush=True)

    # Lead-in silence
    lead_wav = TMP_DIR / "lead.wav"
    with wave.open(str(lead_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(np.zeros(int(lead_in * SR) * 2, dtype=np.int16).tobytes())

    gap_wav = TMP_DIR / "gap.wav"
    with wave.open(str(gap_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(np.zeros(int(gap * SR) * 2, dtype=np.int16).tobytes())

    marks = {}
    cur = lead_in
    lines = [f"file '{lead_wav}'"]
    for i, (nm, rp) in enumerate(zip(seg_names, raw_paths)):
        sw = TMP_DIR / f"{nm}.wav"
        subprocess.run(
            [FFMPEG, "-y", "-i", str(rp), "-af", f"atempo={tempo:.4f},aresample={SR}",
             "-ac", "2", "-ar", str(SR), str(sw)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        sd = probe_dur(sw)
        key = nm.split("-")[0]
        marks[key] = (cur, cur + sd)
        print(f"  {nm}: {cur:.2f} -> {cur+sd:.2f} ({sd:.2f}s)", flush=True)
        lines.append(f"file '{sw}'")
        if i < len(seg_names) - 1:
            lines.append(f"file '{gap_wav}'")
        cur += sd + gap

    lst = TMP_DIR / "concat.txt"
    lst.write_text("\n".join(lines))
    vo_full = TMP_DIR / "vo-full.wav"
    subprocess.run(
        [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(vo_full)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    # Evolving 4-act stereo music + synced foley SFX
    n = int(TARGET_DUR * SR)
    t = np.arange(n, dtype=np.float32) / SR
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(42)

    s1a, s1b = marks["s1"]
    s2a, s2b = marks["s2"]
    s3a, s3b = marks["s3"]
    s4a, s4b = marks["s4"]
    s5a, s5b = marks["s5"]
    s6a, s6b = marks["s6"]
    s3_mid = s3a + (s3b - s3a) * 0.44
    s5_mid = s5a + (s5b - s5a) * 0.42

    # Morning school-bell tension slam at frame 0
    add_sub_boom(L, R, 0.02, 0.26)
    for j, cf in enumerate((880.0, 1174.66)):
        c = synth_note(t - (0.06 + j * 0.14), cf, 4.0, "chime") * 0.08
        L += c
        R += c

    # Act 1 (0 -> s3a): Heartbeat morning rush + corridor pings
    for sec in np.arange(0.0, s3a, 0.55):
        m = (t >= sec) & (t < sec + 0.035)
        if np.any(m):
            tick = synth_note(t[m] - sec, 1780 if int(sec * 2) % 2 == 0 else 1320, 115, "ping") * 0.035
            L[m] += tick
            R[m] += tick
    for bar in np.arange(0.0, s3a, 2.0):
        for f in (130.8, 164.8, 196.0):
            p = synth_note(t - bar, f, 0.9, "rhodes") * 0.038
            L += p * 0.85
            R += p * 0.95
        b = synth_note(t - bar, 65.4, 1.4, "bass") * 0.062
        L += b
        R += b

    # Act 2 (s3a -> s4a): Bright sunlit kalimba discovery
    scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]
    pat = [0, 2, 4, 3, 5, 4, 2, 1]
    step = 60.0 / 108.0 / 2.0
    i, c_t = 0, s3a
    while c_t < s4a:
        pl = synth_note(t - c_t, scale[pat[i % len(pat)]], 6.8, "pluck") * 0.072
        L += pl * (0.95 if i % 2 == 0 else 0.70)
        R += pl * (0.70 if i % 2 == 0 else 0.95)
        if i % 4 == 0:
            b = synth_note(t - c_t, 130.81 if (i // 8) % 2 == 0 else 146.83, 2.8, "bass") * 0.055
            L += b
            R += b
        c_t += step
        i += 1

    # Act 3 (s4a -> s6a): Crisp upbeat modern pulse
    beat = 60.0 / 116.0
    i, c_t = 0, s4a
    while c_t < s6a:
        tl = t - c_t
        if i % 2 == 0:
            m = (tl >= 0) & (tl < 0.14)
            tt = tl[m]
            kick = np.sin(2 * math.pi * (116 * np.exp(-tt * 28) + 46) * tt) * np.exp(-tt * 22) * 0.115
            L[m] += kick
            R[m] += kick
        m2 = (tl >= 0) & (tl < 0.036)
        if np.any(m2):
            hat = rng.standard_normal(int(np.sum(m2))).astype(np.float32) * np.exp(-tl[m2] * 98) * 0.030
            L[m2] += hat
            R[m2] += hat
        notes = [293.66, 369.99, 440.0] if (i // 4) % 2 == 0 else [329.63, 415.30, 493.88]
        if i % 2 == 0:
            for f in notes:
                pl = synth_note(tl, f, 8.8, "pluck") * 0.032
                L += pl
                R += pl
        c_t += beat
        i += 1

    # Act 4 (s6a -> 60s): Heartwarming starry rooftop Rhodes outro
    out_prog = [[261.63, 329.63, 392.00, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63]]
    for idx in range(4):
        bt = s6a + idx * 2.45
        if bt < TARGET_DUR:
            for j, f in enumerate(out_prog[idx % 3]):
                rh = synth_note(t - (bt + j * 0.055), f, 0.50, "rhodes") * 0.060
                L += rh * (0.95 if j % 2 == 0 else 0.72)
                R += rh * (0.72 if j % 2 == 0 else 0.95)

    # Whip-pan transition whooshes at exact cut timestamps
    cuts = [(s2a, 1), (s3a, -1), (s3_mid, 1), (s4a, -1), (s5a, 1), (s5_mid, -1), (s6a, 1)]
    for ct, pd in cuts:
        add_whoosh(L, R, ct, 0.34, 0.22, pd, rng)
        add_sub_boom(L, R, ct, 0.13)

    # Corridor spam pops
    for idx in range(4):
        add_pop(L, R, s2a + 0.35 + idx * 0.72, 720 + idx * 80, 1180 + idx * 90, 0.12, 0.075)

    # Live sync pops in S3b
    for ri in range(3):
        add_pop(L, R, s3_mid + 0.65 + ri * 0.90, 660 + ri * 100, 990 + ri * 130, 0.11, 0.085)

    # Bag checklist ticks in S4
    for ii, dl in enumerate((0.90, 2.25, 3.60)):
        add_pop(L, R, s4a + dl, 560 + ii * 90, 1120 + ii * 140, 0.14, 0.085)

    # PDF complete chime in S5a
    add_pop(L, R, s5_mid - 0.35, 880, 1760, 0.12, 0.12)

    # Quiz tap + victory sparkle chord in S5b
    q_tap = s5_mid + 1.95
    add_pop(L, R, q_tap, 1320, 420, 0.15, 0.05)
    for j, cf in enumerate((523.25, 659.25, 783.99, 1046.50)):
        c = synth_note(t - (q_tap + 0.06 + j * 0.065), cf, 3.0, "chime") * 0.105
        L += c
        R += c

    # Starry logo reveal shimmer
    for j, cf in enumerate((523.25, 783.99, 1046.50, 1318.51)):
        c = synth_note(t - (s6a + 0.10 + j * 0.07), cf, 2.5, "chime") * 0.095
        L += c
        R += c

    fi, fo = int(0.08 * SR), int(0.75 * SR)
    env = np.ones(n, dtype=np.float32)
    env[:fi] = np.linspace(0, 1, fi)
    env[-fo:] = np.linspace(1, 0, fo)
    stereo = np.clip(np.stack([L * env, R * env], axis=1), -0.98, 0.98)

    bed_wav = TMP_DIR / "bed-v4.wav"
    with wave.open(str(bed_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((stereo * 32767.0).astype(np.int16).tobytes())

    master_m4a = AUDIO_DIR / "master-v4-60s.m4a"
    subprocess.run(
        [
            FFMPEG, "-y", "-i", str(vo_full), "-i", str(bed_wav),
            "-filter_complex",
            f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad,volume=3.7[vo];"
            f"[1:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{TARGET_DUR:.2f},volume=1.65[bed];"
            f"[vo][bed]amix=inputs=2:duration=shortest:dropout_transition=0,"
            f"alimiter=limit=0.92:attack=4:release=55,"
            f"afade=t=out:st={TARGET_DUR - 0.65:.2f}:d=0.65[a]",
            "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
            "-t", f"{TARGET_DUR:.2f}", str(master_m4a),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return master_m4a, marks


# ---------- Safe-zone Higgsfield camera engine ----------
def load_cover_hi(path: Path) -> Image.Image:
    """Oversized 1.18x canvas — crisp detail while allowing gentle face-safe tilt/zoom/pan."""
    ow, oh = int(W * 1.18), int(H * 1.18)
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(ow / iw, oh / ih)
    nw, nh = int(iw * sc), int(ih * sc)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0, y0 = (nw - ow) // 2, (nh - oh) // 2
    return im.crop((x0, y0, x0 + ow, y0 + oh))


def camera_shot(src: Image.Image, zoom: float = 1.0, angle_deg: float = 0.0,
                pan_x: float = 0.0, pan_y: float = 0.0) -> Image.Image:
    """Subpixel affine move — zoom/pan keep every character head safely below top negative-space cards."""
    sw, sh = src.size
    rad = math.radians(angle_deg)
    ca = math.cos(rad) / zoom
    sa = math.sin(rad) / zoom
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
    k = min(57, strength | 1)
    pad = k // 2
    padded = np.pad(arr, ((0, 0), (pad, pad), (0, 0)), mode="edge")
    cs = np.cumsum(padded, axis=1)
    out = np.empty_like(arr)
    out[:, 0, :] = cs[:, k - 1, :] / k
    out[:, 1:, :] = (cs[:, k:, :] - cs[:, :-k, :]) / k
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode=img.mode)


def add_vgrad(base: Image.Image, top_rgba: tuple, bot_rgba: tuple, th: int = 500, bh: int = 380) -> Image.Image:
    px = np.zeros((H, W, 4), dtype=np.uint8)
    if th > 0:
        px[:th, :, :3] = top_rgba[:3]
        px[:th, :, 3] = np.linspace(top_rgba[3], 0, th).astype(np.uint8)[:, None]
    if bh > 0:
        px[H - bh:, :, :3] = bot_rgba[:3]
        px[H - bh:, :, 3] = np.linspace(0, bot_rgba[3], bh).astype(np.uint8)[:, None]
    return Image.alpha_composite(base, Image.fromarray(px, mode="RGBA"))


def draw_particles(d: ImageDraw.ImageDraw, t: float, seed: int, count: int, col_rgb: tuple,
                   y_min: int = 80, y_max: int = 740, speed: float = 34.0, r_max: int = 9):
    rng = np.random.default_rng(seed)
    xs = rng.uniform(50, W - 50, count)
    ys = rng.uniform(y_min, y_max, count)
    rs = rng.uniform(3.0, r_max, count)
    ps = rng.uniform(0, 6.28, count)
    for i in range(count):
        yy = y_min + ((ys[i] - y_min - t * speed * (0.6 + 0.6 * (i % 3) / 2)) % (y_max - y_min))
        xx = xs[i] + math.sin(t * 1.6 + ps[i]) * 20
        alpha = int(90 + 115 * (0.5 + 0.5 * math.sin(t * 2.8 + ps[i])))
        rr = rs[i]
        d.ellipse((xx - rr, yy - rr, xx + rr, yy + rr), fill=(*col_rgb, alpha))


def draw_cursor_tap(d: ImageDraw.ImageDraw, x: float, y: float, tap_age: float, col=(16, 185, 129)):
    if 0.0 <= tap_age <= 0.60:
        u = tap_age / 0.60
        rad = 18 + ease_out_cubic(u) * 110
        al = int((1.0 - u) * 235)
        d.ellipse((x - rad, y - rad, x + rad, y + rad), outline=(*col, al), width=max(2, int(8 * (1.0 - u))))
    press = 0.80 if (0.0 <= tap_age <= 0.14) else 1.0
    rr = int(22 * press)
    d.ellipse((x - rr - 5, y - rr - 5, x + rr + 5, y + rr + 5), fill=(15, 23, 42, 120))
    d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(255, 255, 255, 245), outline=(*col, 255), width=5)
    d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(*col, 255))


def draw_confetti(d: ImageDraw.ImageDraw, cx: float, cy: float, age: float, seed: int = 99):
    if age < 0 or age > 1.25:
        return
    rng = np.random.default_rng(seed)
    colors = [(16, 185, 129), (251, 191, 36), (99, 102, 241), (255, 107, 74), (255, 255, 255)]
    for i in range(24):
        ang = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(150, 420)
        vx = math.cos(ang) * spd
        vy = math.sin(ang) * spd - 120
        px = cx + vx * age
        py = cy + vy * age + 380 * age * age
        fade = clamp01(1.0 - age / 1.25)
        sz = rng.uniform(6, 13) * (0.45 + 0.55 * fade)
        d.rounded_rectangle((px - sz, py - sz * 0.55, px + sz, py + sz * 0.55),
                            radius=3, fill=(*colors[i % len(colors)], int(255 * fade)))


def pill(d: ImageDraw.ImageDraw, cx: int, y: int, text: str, fnt: ImageFont.FreeTypeFont,
         bg: tuple, fg: tuple, outline: tuple | None = None, px: int = 36, py: int = 14, ow: int = 3):
    tw = d.textlength(text, font=fnt)
    bb = fnt.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=fnt, fill=fg)
    return y1


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int,
               shadow_c=(99, 102, 241, 175)) -> Image.Image:
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", lg.size, shadow_c), (x, y + max(6, size // 13)), lg.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(10, size // 8)))
    out = Image.alpha_composite(canvas, sh)
    out.paste(lg, (x, y), lg)
    return out


def draw_karaoke_caption(d: ImageDraw.ImageDraw, t: float, caps: list):
    """Compact high-contrast karaoke captions pinned safely near bottom (y=1635..1780) — NEVER over faces!"""
    f_cap = font(F_PJS_8, 46)
    for s, e, lines, hi_rgb in caps:
        if not (s <= t < e):
            continue
        prog = clamp01((t - s) / max(0.25, (e - s) * 0.90))
        all_words = [w for ln in lines for w in ln.split()]
        active_idx = min(max(1, len(all_words)) - 1, int(prog * max(1, len(all_words))))

        pop_k = ease_out_back(clamp01((t - s) / 0.18), overshoot=1.25)
        y_off = int((1.0 - min(1.0, pop_k)) * 24)
        y_base = 1665 - (len(lines) * 68) // 2 + y_off

        wi = 0
        for li, ln in enumerate(lines):
            words = ln.split()
            sp_w = d.textlength(" ", font=f_cap)
            word_ws = [d.textlength(w, font=f_cap) for w in words]
            total_px = sum(word_ws) + sp_w * max(0, len(words) - 1)
            ly = y_base + li * 78
            pad_x = 30
            d.rounded_rectangle(((W - total_px) / 2 - pad_x, ly - 10, (W + total_px) / 2 + pad_x, ly + 60),
                                radius=22, fill=(10, 14, 28, 224))
            cx = (W - total_px) / 2
            for w, ww in zip(words, word_ws):
                if wi == active_idx:
                    d.rounded_rectangle((cx - 8, ly - 4, cx + ww + 8, ly + 53),
                                        radius=14, fill=(*hi_rgb, 255))
                    fg = (12, 16, 30, 255) if sum(hi_rgb) > 430 else (255, 255, 255, 255)
                elif wi < active_idx:
                    fg = (255, 255, 255, 255)
                else:
                    fg = (203, 213, 225, 210)
                d.text((cx, ly), w, font=f_cap, fill=fg)
                cx += ww + sp_w
                wi += 1
        break


def draw_glow_arc_dots(d: ImageDraw.ImageDraw, t: float, pts: list[tuple[int, int]]):
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        for k in range(2):
            u = (t * 0.90 + i * 0.30 + k * 0.50) % 1.0
            px = x0 + (x1 - x0) * u
            py = y0 + (y1 - y0) * u - math.sin(u * math.pi) * 80
            rr = 10 if k == 0 else 7
            d.ellipse((px - rr - 6, py - rr - 6, px + rr + 6, py + rr + 6), fill=(99, 102, 241, 82))
            d.ellipse((px - rr, py - rr, px + rr, py + rr), fill=(110, 231, 183, 245))


def main():
    logo = Image.open(LOGO_PATH).convert("RGBA")
    master_m4a, marks = build_audio_and_marks()

    s1a, s1b = marks["s1"]
    s2a, s2b = marks["s2"]
    s3a, s3b = marks["s3"]
    s4a, s4b = marks["s4"]
    s5a, s5b = marks["s5"]
    s6a, s6b = marks["s6"]
    s3_mid = s3a + (s3b - s3a) * 0.44
    s5_mid = s5a + (s5b - s5a) * 0.42

    imgs = {
        "gate": load_cover_hi(IMG_DIR / "v4-01-gate-shock.jpg"),
        "corridor": load_cover_hi(IMG_DIR / "v4-02-corridor-spam.jpg"),
        "chill": load_cover_hi(IMG_DIR / "v4-03-chill-friend.jpg"),
        "phones": load_cover_hi(IMG_DIR / "v4-04-code-constellation.jpg"),
        "bag": load_cover_hi(IMG_DIR / "v4-05-bag-diorama.jpg"),
        "pdf": load_cover_hi(IMG_DIR / "v4-06-pdf-spark.jpg"),
        "quiz": load_cover_hi(IMG_DIR / "v4-07-quiz-desk.jpg"),
        "rooftop": load_cover_hi(IMG_DIR / "v4-08-rooftop-peace.jpg"),
    }

    captions = [
        (s1a, s1a + 4.8, ["Morning 7:55 AM. Gate pe bola:", "aaj Physics file submit thi!"], (251, 191, 36)),
        (s1a + 4.8, s2a - 0.1, ["Dil haath mein aa gaya.", "Tumhare saath bhi hua hai na?"], (248, 113, 113)),

        (s2a, s2a + 4.0, ["Raat ko hi group pe poocha tha...", "300 memes + 12 voice notes."], (248, 113, 113)),
        (s2a + 4.0, s3a - 0.1, ["Ek blurry photo ke neeche", "asli notice hi dab gaya!"], (251, 146, 60)),

        (s3a, s3_mid, ["Tabhi chill bande ne bataya", "apna daily shortcut..."], (251, 191, 36)),
        (s3_mid, s4a - 0.1, ["Ek single class code!", "CR daale -> poori class sync."], (129, 140, 248)),

        (s4a, s4a + 4.3, ["Raat 9 baje automatic alert:", "kal kaunsi books + file pack."], (52, 211, 153)),
        (s4a + 4.3, s5a - 0.1, ["Zero confusion.", "Zero subah ka panic!"], (52, 211, 153)),

        (s5a, s5_mid, ["40-page chapter PDF daalo.", "10 second mein quiz ready."], (255, 107, 74)),
        (s5_mid, s6a - 0.1, ["Na login, na cloud upload.", "Seedha phone pe practice."], (52, 211, 153)),

        (s6a, s6a + 4.8, ["Simple naam hai ClassPulse.", "Free • Code: 10-DEMO"], (129, 140, 248)),
        (s6a + 4.8, TARGET_DUR + 0.1, ["Save karo & us bhulakkad", "dost ko abhi bhej do!"], (251, 191, 36)),
    ]

    cut_times = [s2a, s3a, s3_mid, s4a, s5a, s5_mid, s6a]

    out_mp4 = OUT_DIR / "classpulse-60s-v4-clean.mp4"
    total_frames = int(round(TARGET_DUR * FPS))
    print(f"Rendering {total_frames} frames -> {out_mp4} ...", flush=True)

    ff = subprocess.Popen(
        [
            FFMPEG, "-y",
            "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
            "-i", "-", "-i", str(master_m4a),
            "-c:v", "libx264", "-preset", "fast", "-crf", "20",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-c:a", "copy", "-shortest", str(out_mp4),
        ],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    sample_ts = [1.8, s2a + 3.2, s3a + 1.8, s3_mid + 3.2, s4a + 4.4,
                 s5a + 2.5, s5_mid + 2.8, TARGET_DUR - 1.6]
    sample_map = {min(total_frames - 1, int(round(st * FPS))): i for i, st in enumerate(sample_ts)}
    thumbs: list[Image.Image | None] = [None] * len(sample_ts)

    f_mega = font(F_PJS_8, 86)
    f_hook = font(F_PJS_8, 56)
    f_clock = font(F_MONO, 76)
    f_brand = font(F_PJS_8, 80)
    f_ui_xl = font(F_PJS_8, 38)
    f_ui_b = font(F_PJS_8, 33)
    f_ui_m = font(F_PJS_7, 27)
    f_mono_lg = font(F_MONO, 32)
    f_mono_sm = font(F_MONO, 25)
    f_mono_xs = font(F_MONO, 22)

    WHITE = (255, 255, 255, 255)
    INK = (15, 23, 42, 255)

    for fi in range(total_frames):
        t = fi / FPS

        # Whip-pan directional motion blur near cuts + final seamless pulse
        whip_blur = 0
        whip_shift = 0.0
        for ct in cut_times:
            dt = t - ct
            if abs(dt) < 0.13:
                u = 1.0 - abs(dt) / 0.13
                whip_blur = max(whip_blur, int(u * 44))
                whip_shift = (1.0 if dt >= 0 else -1.0) * (u ** 1.4) * 1.8

        # ---------- FACE-SAFE CAMERA CHOREOGRAPHY ----------
        # Note: zoom kept ~1.00–1.08 & subtle pan_y keeps heads/objects strictly below UI safe zone!
        if t < s2a:
            # 01 Morning Gate Shock (top 42% pure blue-gold sky)
            u = t / max(0.1, s2a)
            crash = 1.0 + 0.08 * ease_out_cubic(min(1.0, t / 0.7)) + 0.03 * u
            tilt = math.sin(t * 2.2) * 1.1
            sx = math.sin(t * 17.0) * 0.035
            base = camera_shot(imgs["gate"], zoom=crash, angle_deg=tilt, pan_x=whip_shift + sx, pan_y=-0.22)
            base = add_vgrad(base, (10, 22, 48, 130), (10, 14, 28, 185), 520, 360)

        elif t < s3a:
            # 02 Dim Corridor Spam (top 42% pure dark-indigo wall)
            u = (t - s2a) / max(0.1, s3a - s2a)
            pop_shake = 0.0
            for idx in range(4):
                pt = s2a + 0.35 + idx * 0.72
                if 0 <= t - pt < 0.18:
                    pop_shake += (1.0 - (t - pt) / 0.18) * 0.14 * (1 if idx % 2 == 0 else -1)
            base = camera_shot(imgs["corridor"], zoom=1.02 + 0.06 * u,
                               angle_deg=pop_shake * 4.0, pan_x=whip_shift + pop_shake * 0.4, pan_y=-0.22)
            base = add_vgrad(base, (10, 14, 34, 105), (8, 10, 24, 195), 400, 360)

        elif t < s3_mid:
            # 03 Sunlit Chill Friend (top 45% pure golden cream wall)
            u = (t - s3a) / max(0.1, s3_mid - s3a)
            base = camera_shot(imgs["chill"], zoom=1.01 + 0.06 * ease_in_out(u),
                               angle_deg=math.sin(u * math.pi) * 1.2, pan_x=whip_shift, pan_y=-0.22)
            base = add_vgrad(base, (58, 34, 10, 75), (20, 14, 8, 170), 300, 340)

        elif t < s4a:
            # 04 Pastel 4-Phone Constellation (top 46% pure deep royal-indigo bokeh)
            u = (t - s3_mid) / max(0.1, s4a - s3_mid)
            base = camera_shot(imgs["phones"], zoom=1.01 + 0.07 * ease_in_out(u),
                               angle_deg=math.sin(t * 1.3) * 1.0, pan_x=whip_shift, pan_y=-0.24)
            base = add_vgrad(base, (8, 14, 48, 85), (10, 14, 36, 185), 320, 350)

        elif t < s5a:
            # 05 Floating Bag Diorama (push DOWN slightly so books stay cleanly below card!)
            u = (t - s4a) / max(0.1, s5a - s4a)
            base = camera_shot(imgs["bag"], zoom=1.00 + 0.04 * u,
                               angle_deg=math.sin(t * 1.4) * 0.7, pan_x=whip_shift, pan_y=-0.52)
            base = add_vgrad(base, (12, 34, 28, 80), (10, 16, 20, 170), 280, 340)

        elif t < s5_mid:
            # 06 Coral PDF -> Flashcards (top 41% pure coral-peach backdrop)
            u = (t - s5a) / max(0.1, s5_mid - s5a)
            yoyo = 1.00 + 0.06 * (0.5 - 0.5 * math.cos(u * 2.0 * math.pi))
            base = camera_shot(imgs["pdf"], zoom=yoyo, angle_deg=math.sin(u * math.pi) * 1.3,
                               pan_x=whip_shift, pan_y=-0.30)
            base = add_vgrad(base, (120, 36, 18, 95), (28, 18, 22, 180), 300, 350)

        elif t < s6a:
            # 07 Cozy Study Boy + Starry Window (top 44% pure dark starry window!)
            u = (t - s5_mid) / max(0.1, s6a - s5_mid)
            q_tap = s5_mid + 1.95
            hit_pop = math.sin((t - q_tap) / 0.30 * math.pi) * 0.03 if 0 <= t - q_tap < 0.30 else 0.0
            base = camera_shot(imgs["quiz"], zoom=1.01 + 0.05 * u + hit_pop,
                               angle_deg=math.sin(t * 1.2) * 0.8, pan_x=whip_shift, pan_y=-0.26)
            base = add_vgrad(base, (6, 10, 28, 80), (8, 12, 26, 185), 320, 340)

        else:
            # 08 Starry Rooftop Peace (top 51% HUGE starry twilight sky — boy smiles UP at logo!)
            u = (t - s6a) / max(0.1, TARGET_DUR - s6a)
            base = camera_shot(imgs["rooftop"], zoom=1.06 - 0.05 * ease_out_cubic(min(1.0, u * 1.2)),
                               angle_deg=math.sin(t * 0.9) * 0.6, pan_x=whip_shift, pan_y=-0.30)
            base = add_vgrad(base, (6, 10, 36, 70), (8, 12, 28, 185), 300, 360)

        if whip_blur > 2:
            base = horizontal_motion_blur(base, whip_blur)

        d = ImageDraw.Draw(base)

        # ---------- SAFE-ZONE INTERACTIVE UI (ZERO FACE / OBJECT OVERLAP!) ----------
        if t < s2a:
            # Strictly inside sky y = 100..540 (boy's hair begins ~840+!)
            mins = 55 + min(4, int((t / max(0.1, s2a)) * 5))
            clk_txt = f"07:{mins:02d} AM" if mins < 60 else "08:00 AM"
            k = ease_out_back(clamp01(t / 0.30), overshoot=1.9)
            yo = int((1.0 - min(1.0, k)) * -40)
            pill(d, W // 2, 108 + yo, "SCHOOL GATE  |  MORNING PANIC", f_mono_sm,
                 bg=(185, 28, 28, 240), fg=WHITE, outline=(254, 202, 202, 220), px=34, py=13)
            cw = d.textlength(clk_txt, font=f_clock)
            d.text(((W - cw) / 2 + 4, 202 + yo + 4), clk_txt, font=f_clock, fill=(0, 0, 0, 145))
            d.text(((W - cw) / 2, 202 + yo), clk_txt, font=f_clock, fill=(254, 243, 199, 255))
            h1 = "PHYSICS FILE"
            h2 = "SUBMIT TODAY!"
            d.text(((W - d.textlength(h1, font=f_mega)) / 2 + 3, 304 + yo + 3), h1, font=f_mega, fill=(15, 23, 42, 140))
            d.text(((W - d.textlength(h1, font=f_mega)) / 2, 304 + yo), h1, font=f_mega, fill=WHITE)
            pill(d, W // 2, 426 + yo, h2, f_hook, bg=(251, 191, 36, 250), fg=INK, px=42, py=14)
            draw_particles(d, t, seed=11, count=14, col_rgb=(254, 240, 138), y_min=90, y_max=680, speed=28, r_max=7)

        elif t < s3a:
            # Strictly inside dark hallway wall y = 88..615 (boy's hair begins ~840+!)
            u = clamp01((t - s2a) / max(0.2, s3a - s2a))
            unread = min(318, 12 + int(306 * (u ** 0.72)))
            pill(d, W // 2, 92, f"CLASS GROUP  |  {unread}+ UNREAD", f_mono_lg,
                 bg=(220, 38, 38, 245), fg=WHITE, outline=(254, 202, 202, 225), px=38, py=15)
            bubbles = [
                (0.35, "300 meme stickers forwarded", (248, 113, 113)),
                (1.07, "12 voice notes (no one heard)", (251, 146, 60)),
                (1.79, "blurred_datesheet_final2.jpg", (248, 113, 113)),
                (2.51, "Bhai kal holiday hai kya??", (250, 204, 21)),
            ]
            by = 200
            for idx, (dt_s, msg, dot_c) in enumerate(bubbles):
                mt = s2a + dt_s
                if t >= mt:
                    mk = ease_out_back(clamp01((t - mt) / 0.24), overshoot=1.8)
                    ox = int((1.0 - mk) * (130 if idx % 2 == 0 else -130))
                    d.rounded_rectangle((62 + ox, by, W - 62 + ox, by + 84), radius=26,
                                        fill=(15, 23, 42, 232), outline=(*dot_c, 220), width=3)
                    d.ellipse((90 + ox, by + 27, 120 + ox, by + 57), fill=(*dot_c, 255))
                    d.text((140 + ox, by + 24), msg, font=f_ui_m, fill=WHITE)
                by += 102

        elif t < s3_mid:
            # Strictly inside sunlit golden wall y = 135..540 (boy's hair begins ~890+!)
            draw_particles(d, t, seed=21, count=18, col_rgb=(254, 240, 138), y_min=110, y_max=680, speed=30, r_max=11)
            k = ease_out_back(clamp01((t - s3a) / 0.34), overshoot=2.0)
            pulse = 1.0 + 0.035 * math.sin(t * 5.8)
            f_pop = font(F_PJS_8, int(68 * max(0.5, min(1.0, k)) * pulse))
            txt = "ONE SHORTCUT."
            tw = d.textlength(txt, font=f_pop)
            d.rounded_rectangle(((W - tw) / 2 - 44, 168, (W + tw) / 2 + 44, 290), radius=61,
                                fill=(255, 250, 235, 248), outline=(217, 119, 6, 255), width=5)
            d.text(((W - tw) / 2, 189), txt, font=f_pop, fill=(146, 64, 14, 255))
            if t > s3a + 1.2:
                pill(d, W // 2, 342, "NO MORE BEGGING IN GROUP CHAT", f_mono_sm,
                     bg=(15, 23, 42, 224), fg=(254, 243, 199, 255), px=34, py=14)

        elif t < s4a:
            # Strictly inside deep royal indigo bokeh y = 110..625 (4 phones begin ~910+!)
            draw_glow_arc_dots(d, t, [(220, 1080), (430, 1020), (650, 1060), (860, 1110)])
            k = ease_out_back(clamp01((t - s3_mid) / 0.34), overshoot=1.65)
            yo = int((1.0 - min(1.0, k)) * -80)
            cx0, cy0, cx1, cy1 = 52, 120 + yo, W - 52, 608 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=40,
                                fill=(255, 255, 255, 248), outline=(165, 180, 252, 255), width=5)
            dot_r = 11 + int(3 * abs(math.sin(t * 5.0)))
            d.ellipse((cx0 + 50 - dot_r, cy0 + 50 - dot_r, cx0 + 50 + dot_r, cy0 + 50 + dot_r),
                      fill=(16, 185, 129, 255))
            d.text((cx0 + 80, cy0 + 34), "CLASS XI-B  |  LIVE SYNC", font=f_mono_sm, fill=(67, 56, 202, 255))
            d.rounded_rectangle((cx1 - 260, cy0 + 24, cx1 - 30, cy0 + 76), radius=26, fill=(74, 77, 230, 255))
            ct = "CODE: 10-DEMO"
            d.text((cx1 - 145 - d.textlength(ct, font=f_mono_xs) / 2, cy0 + 37), ct, font=f_mono_xs, fill=WHITE)
            rows = [
                ("09:00", "Physics File (Submit)", (245, 158, 11), 0.65, "PINNED"),
                ("10:15", "Maths Register  Ch.6", (74, 77, 230), 1.55, "LIVE"),
                ("12:00", "Pre-board Datesheet", (16, 185, 129), 2.45, "SYNCED"),
            ]
            for ri, (rtm, rlbl, rcol, dl, badge) in enumerate(rows):
                ry = cy0 + 106 + ri * 120
                active = t >= s3_mid + dl
                bg = (236, 253, 245, 255) if (active and ri == 2) else ((241, 245, 255, 255) if active else (248, 250, 252, 255))
                d.rounded_rectangle((cx0 + 32, ry, cx1 - 32, ry + 100), radius=24,
                                    fill=bg, outline=(*rcol, 195 if active else 60), width=3)
                d.ellipse((cx0 + 58, ry + 34, cx0 + 90, ry + 66), fill=(*rcol, 255))
                d.text((cx0 + 112, ry + 18), rtm, font=f_mono_xs, fill=(71, 85, 105, 255))
                d.text((cx0 + 112, ry + 48), rlbl, font=f_ui_b, fill=INK)
                b_txt = badge if active else "WAIT..."
                btw = d.textlength(b_txt, font=f_mono_xs)
                bx1 = cx1 - 54
                bx0 = bx1 - btw - 34
                d.rounded_rectangle((bx0, ry + 27, bx1, ry + 73), radius=23,
                                    fill=(*rcol, 255) if active else (148, 163, 184, 255))
                d.text((bx0 + 17, ry + 37), b_txt, font=f_mono_xs, fill=WHITE)

        elif t < s5a:
            # Strictly inside soft sage-mint wall y = 92..575 (hovering books pushed safely lower ~780+!)
            k = ease_out_back(clamp01((t - s4a) / 0.34), overshoot=1.65)
            yo = int((1.0 - min(1.0, k)) * -80)
            cx0, cy0, cx1, cy1 = 56, 98 + yo, W - 56, 568 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(255, 255, 255, 248), outline=(110, 231, 183, 255), width=5)
            delays = [0.90, 2.25, 3.60]
            done = sum(1 for dl in delays if t >= s4a + dl)
            d.text((cx0 + 40, cy0 + 30), "9:00 PM  |  PACK TONIGHT", font=f_mono_sm, fill=(5, 150, 105, 255))
            d.rounded_rectangle((cx1 - 210, cy0 + 20, cx1 - 32, cy0 + 74), radius=27,
                                fill=(16, 185, 129, 255) if done == 3 else (15, 23, 42, 255))
            ct = f"{done}/3 READY"
            d.text((cx1 - 121 - d.textlength(ct, font=f_mono_xs) / 2, cy0 + 35), ct, font=f_mono_xs, fill=WHITE)
            items = [
                ("Physics Lab File (Submit!)", "PRIORITY 1"),
                ("Maths Register + Geometry", "PERIOD 1"),
                ("Water Bottle + Diary", "DAILY"),
            ]
            cursor_xy = None
            tap_age = 9.0
            for ii, ((title, sub), dl) in enumerate(zip(items, delays)):
                iy = cy0 + 100 + ii * 116
                checked = t >= s4a + dl
                d.rounded_rectangle((cx0 + 30, iy, cx1 - 30, iy + 96), radius=24,
                                    fill=(209, 250, 229, 255) if checked else (244, 246, 250, 255),
                                    outline=(16, 185, 129, 220 if checked else 75), width=3)
                d.rounded_rectangle((cx0 + 54, iy + 22, cx0 + 106, iy + 74), radius=15,
                                    fill=(16, 185, 129, 255) if checked else (226, 232, 240, 255))
                if checked:
                    d.line([(cx0 + 65, iy + 48), (cx0 + 76, iy + 61), (cx0 + 95, iy + 35)], fill=WHITE, width=6)
                d.text((cx0 + 128, iy + 14), title, font=f_ui_b, fill=(6, 78, 59, 255) if checked else INK)
                d.text((cx0 + 128, iy + 58), sub, font=f_mono_xs, fill=(5, 150, 105, 255) if checked else (100, 116, 139, 255))
                if ii == min(2, max(0, done if done < 3 else 2)):
                    cursor_xy = (cx0 + 80, iy + 48)
                    tap_age = t - (s4a + dl)
            if cursor_xy is not None and tap_age < 0.35:
                draw_cursor_tap(d, cursor_xy[0], cursor_xy[1], tap_age, col=(16, 185, 129))
            if done == 3:
                draw_confetti(d, W // 2, cy0 + 220, t - (s4a + 3.60), seed=55)

        elif t < s5_mid:
            # Strictly inside warm coral gradient y = 110..505 (flashcards stay lower ~800+!)
            u = clamp01((t - s5a) / max(0.3, s5_mid - s5a - 0.35))
            pct = int(u * 100)
            draw_particles(d, t, seed=33, count=20, col_rgb=(255, 237, 213), y_min=100, y_max=680, speed=50, r_max=9)
            pill(d, W // 2, 116, "40-PAGE PDF  TO  MCQ QUIZ", f_mono_lg,
                 bg=(255, 255, 255, 248), fg=(234, 88, 12, 255), outline=(255, 107, 74, 240), px=40, py=16)
            cx0, cy0, cx1, cy1 = 96, 246, W - 96, 464
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=36,
                                fill=(15, 23, 42, 236), outline=(255, 138, 101, 255), width=4)
            d.text((cx0 + 40, cy0 + 36), "GENERATING QUIZ...", font=f_mono_sm, fill=(254, 215, 170, 255))
            pt = f"{pct}%"
            d.text((cx1 - 42 - d.textlength(pt, font=f_clock), cy0 + 24), pt, font=f_clock,
                   fill=(52, 211, 153, 255) if pct >= 100 else WHITE)
            bx0, by0, bx1, by1 = cx0 + 40, cy0 + 140, cx1 - 40, cy0 + 174
            d.rounded_rectangle((bx0, by0, bx1, by1), radius=17, fill=(51, 65, 85, 255))
            d.rounded_rectangle((bx0, by0, bx0 + max(24, int((bx1 - bx0) * u)), by1), radius=17, fill=(255, 107, 74, 255))
            # Sweeping scan beam strictly across the paper stack (y=900..1500)
            ly = int(920 + (0.5 + 0.5 * math.sin(t * 4.2)) * 560)
            d.rectangle((90, ly - 14, W - 90, ly + 14), fill=(255, 237, 213, 62))
            d.rectangle((90, ly - 3, W - 90, ly + 3), fill=(255, 255, 255, 235))

        elif t < s6a:
            # Strictly inside huge dark starry window y = 138..620 (smiling boy begins ~880+!)
            k = ease_out_back(clamp01((t - s5_mid) / 0.34), overshoot=1.65)
            yo = int((1.0 - min(1.0, k)) * -80)
            cx0, cy0, cx1, cy1 = 52, 162 + yo, W - 52, 622 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(255, 255, 255, 248), outline=(199, 210, 254, 255), width=5)
            d.text((cx0 + 40, cy0 + 32), "NO LOGIN  |  OFFLINE SAFE", font=f_mono_sm, fill=(74, 77, 230, 255))
            rem = max(0.0, 1.0 - (t - s5_mid) / max(0.5, s6a - s5_mid))
            d.ellipse((cx1 - 110, cy0 + 22, cx1 - 40, cy0 + 92), outline=(226, 232, 240, 255), width=8)
            d.arc((cx1 - 110, cy0 + 22, cx1 - 40, cy0 + 92), start=-90, end=-90 + int(360 * rem),
                  fill=(255, 107, 74, 255), width=9)
            d.text((cx0 + 40, cy0 + 104), "Hybridisation of carbon\nin ethene (C2H4)?", font=f_ui_xl, fill=INK)

            q_tap = s5_mid + 1.95
            hit = t >= q_tap
            ow, ox = 282, cx0 + 40
            for code, lbl, is_ok in [("A", "sp³", False), ("B", "sp²", True), ("C", "sp", False)]:
                hi = is_ok and hit
                d.rounded_rectangle((ox, cy0 + 252, ox + ow, cy0 + 382), radius=28,
                                    fill=(16, 185, 129, 255) if hi else (241, 245, 249, 255),
                                    outline=(5, 150, 105, 255) if hi else (203, 213, 225, 255), width=5 if hi else 3)
                d.text((ox + 34, cy0 + 294), f"{code}.  {lbl}", font=f_ui_xl, fill=WHITE if hi else INK)
                ox += ow + 24

            bx = cx0 + 40 + (ow + 24) + ow // 2
            by = cy0 + 317
            glide = ease_out_cubic(clamp01((t - (s5_mid + 0.45)) / 1.40))
            if t - q_tap < 0.36:
                draw_cursor_tap(d, (cx0 + 150) + (bx - (cx0 + 150)) * glide,
                                (cy0 + 410) + (by - (cy0 + 410)) * glide, t - q_tap, col=(16, 185, 129))
            if hit:
                age = t - q_tap
                draw_confetti(d, bx, by - 26, age, seed=77)
                if age < 2.8:
                    fly = int(ease_out_cubic(clamp01(age / 0.75)) * 34)
                    al = int(255 * clamp01(1.0 - max(0.0, age - 1.6) / 1.2))
                    xp_y = cy0 - 52 - fly
                    d.rounded_rectangle((W // 2 - 134, xp_y, W // 2 + 134, xp_y + 58),
                                        radius=29, fill=(16, 185, 129, al), outline=(255, 255, 255, al), width=3)
                    xp_t = "+100 XP  CORRECT"
                    d.text((W // 2 - d.textlength(xp_t, font=f_mono_xs) / 2, xp_y + 17), xp_t, font=f_mono_xs, fill=(255, 255, 255, al))

        else:
            # Strictly inside vast starry twilight sky y = 80..720 (smiling boy looks UP from ~1000+!)
            u = t - s6a
            k = ease_out_back(clamp01(u / 0.42), overshoot=1.85)
            breathe = 1.0 + 0.035 * math.sin(t * 3.8)
            lg_sz = int(230 * max(0.25, min(1.08, k)) * breathe)
            cy_logo = 225
            for ri, rr in enumerate((155, 196)):
                ang = t * (1.6 if ri == 0 else -1.2)
                d.arc((W // 2 - rr, cy_logo - rr, W // 2 + rr, cy_logo + rr),
                      start=int(math.degrees(ang)), end=int(math.degrees(ang)) + 110,
                      fill=((129, 140, 248, 175) if ri == 0 else (52, 211, 153, 155)), width=5)
            base = paste_logo(base, logo, W // 2, cy_logo, lg_sz, shadow_c=(99, 102, 241, 180))
            d = ImageDraw.Draw(base)
            bt = "ClassPulse"
            d.text(((W - d.textlength(bt, font=f_brand)) / 2 + 4, 376 + 4), bt, font=f_brand, fill=(0, 0, 0, 140))
            d.text(((W - d.textlength(bt, font=f_brand)) / 2, 376), bt, font=f_brand, fill=WHITE)
            pill(d, W // 2, 492, "FREE  |  CODE: 10-DEMO", f_mono_lg,
                 bg=(15, 23, 42, 238), fg=(167, 243, 208, 255), outline=(52, 211, 153, 235), px=40, py=15)

            if u > 2.4:
                b_pulse = int(6 * math.sin(t * 6.5))
                d.rounded_rectangle((96, 608 + b_pulse, 518, 696 + b_pulse), radius=44,
                                    fill=(251, 191, 36, 250), outline=WHITE, width=4)
                bkx, bky = 138, 636 + b_pulse
                d.polygon([(bkx, bky), (bkx + 21, bky), (bkx + 21, bky + 30), (bkx + 10, bky + 21), (bkx, bky + 30)], fill=INK)
                d.text((178, 638 + b_pulse), "SAVE FOR EXAMS", font=f_mono_sm, fill=INK)
                d.rounded_rectangle((562, 608 - b_pulse, 984, 696 - b_pulse), radius=44,
                                    fill=(74, 77, 230, 250), outline=WHITE, width=4)
                px0, py0 = 602, 652 - b_pulse
                d.polygon([(px0, py0 - 13), (px0 + 26, py0), (px0, py0 + 13), (px0 + 7, py0)], fill=WHITE)
                d.text((646, 638 - b_pulse), "SEND TO FRIEND", font=f_mono_sm, fill=WHITE)
            draw_particles(d, t, seed=88, count=16, col_rgb=(165, 180, 252), y_min=90, y_max=760, speed=30, r_max=8)

        # Bottom karaoke captions safely below characters
        draw_karaoke_caption(d, t, captions)

        # Minimal footer URL only in final beat
        if t >= s6a:
            ft = "classpulse-blond.vercel.app"
            d.text(((W - d.textlength(ft, font=f_mono_xs)) / 2, 1825), ft, font=f_mono_xs, fill=(226, 232, 240, 220))

        frame = base.convert("RGB")
        ff.stdin.write(frame.tobytes())
        if fi in sample_map:
            thumbs[sample_map[fi]] = frame.resize((270, 480), Image.Resampling.LANCZOS)

    ff.stdin.close()
    rc = ff.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed rc={rc}")

    # Crisp 4x2 contact sheet covering ALL 8 brand-new scenes!
    sheet = Image.new("RGB", (270 * 4 + 30, 480 * 2 + 56), (10, 12, 22))
    sd = ImageDraw.Draw(sheet)
    labels = ["01 Gate 7:55 AM", "02 Corridor 318+", "03 One Shortcut", "04 Phone Sync",
              "05 Bag 9:00 PM", "06 PDF Scanner", "07 Quiz +100 XP", "08 Rooftop Logo"]
    for i, th in enumerate(thumbs):
        if th is None:
            continue
        r, c = divmod(i, 4)
        x, y = c * 276 + 6, r * 504 + 28
        sheet.paste(th, (x, y))
        sd.text((x + 6, y - 20), labels[i], font=font(F_MONO, 14), fill=(226, 232, 240))
    sheet_path = ROOT / "contact-sheet-v4-clean.jpg"
    sheet.save(sheet_path, quality=92)
    print(f"DONE -> {out_mp4} ({out_mp4.stat().st_size / 1048576:.2f} MB) | SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    main()
