#!/usr/bin/env python3
"""
ClassPulse v3 — 60s Interactive Cinema Reel (Higgsfield-Inspired Camera Controls)
Key upgrades driven by user feedback + Higgsfield camera preset language:
  1. NO top progress bar — zero completion timer so viewers stay locked in.
  2. Bigger, bolder full-bleed visuals (980px interactive cards, 76–90px impact hooks,
     270px breathing 3D clay logo, 54px word-by-word karaoke captions).
  3. True interactive motion on EVERY frame (affine subpixel camera choreography):
     - Crash Zoom In, Dutch Angle, Handheld jitter, Snorricam shake
     - Directional motion-blur Whip Pan transitions between scenes
     - Hitchcock Dolly Zoom / Focus-pull + animated golden bokeh
     - YoYo speed-ramp zoom + sweeping laser PDF scanner (0% -> 100%)
     - Bullet-Time sway + animated cursor taps, ripples, auto-ticking checklists,
       live unread counter (12 -> 412+), live ticking clock (11:52 -> 11:59),
       live MCQ tap + emerald confetti burst + floating +100 XP!
  4. Procedural cinematic SFX layer (whip whooshes, chat pops, tap clicks,
     tick chimes, laser sweep, victory ding, logo shimmer) synced to every action.
  5. Seamless final zoom-whip loop back toward Beat 01 to boost IG replays.
Specs: 1080x1920, 30fps, exact 60.00s, H.264 yuv420p +faststart, AAC 48kHz stereo.
"""
import math
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
AB_IMG = ROOT.parent / "ab-pack" / "assets" / "img"
V2_IMG = ROOT.parent / "v2-60s" / "assets" / "img"
V2_AUDIO = ROOT.parent / "v2-60s" / "assets" / "audio"
AUDIO_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "renders"
TMP_DIR = Path("/tmp/v3-60s-tmp")
AUDIO_DIR.mkdir(parents=True, exist_ok=True)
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


def ease_out_back(x: float, overshoot: float = 1.85) -> float:
    x = clamp01(x)
    c3 = overshoot + 1.0
    return 1.0 + c3 * ((x - 1.0) ** 3) + overshoot * ((x - 1.0) ** 2)


def probe_dur(p: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(p)], text=True
    ).strip())


# ---------- Audio engine: v2 VO + evolving 4-act bed + NEW Higgsfield SFX ----------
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


def add_whoosh(L: np.ndarray, R: np.ndarray, t_arr: np.ndarray, tc: float, dur: float, amp: float,
               pan_dir: int, rng: np.random.Generator):
    """Band-swept noise whip-pan whoosh."""
    s = max(0, int((tc - dur * 0.55) * SR))
    e = min(L.size, int((tc + dur * 0.45) * SR))
    if e <= s:
        return
    u = np.linspace(0.0, 1.0, e - s, dtype=np.float32)
    env = np.maximum(0.0, np.sin(math.pi * u)) ** 1.7
    noise = rng.standard_normal(e - s).astype(np.float32)
    # Fast smoothing kernel modulated over time for air-sweep feel
    k = 18
    kernel = np.ones(k, dtype=np.float32) / k
    smooth = np.convolve(noise, kernel, mode="same")
    # Sub punch near center
    sub = np.sin(2 * math.pi * (95.0 * np.exp(-u * 2.2) + 42.0) * u * dur) * np.exp(-((u - 0.5) * 4.5) ** 2) * 0.45
    sig = (smooth * 2.6 + sub) * env * amp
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
    e = min(L.size, int((tc + 0.42) * SR))
    if e <= s:
        return
    tt = np.arange(e - s, dtype=np.float32) / SR
    freq = 110.0 * np.exp(-tt * 8.5) + 38.0
    ph = 2.0 * math.pi * np.cumsum(freq) / SR
    sig = np.tanh(np.sin(ph) * 1.4) * np.exp(-tt * 6.5) * amp
    L[s:e] += sig
    R[s:e] += sig


def build_audio_and_marks() -> tuple[Path, dict]:
    seg_names = ["s1-hook", "s2-turn", "s3-step1", "s4-step2", "s5-step3", "s6-outro"]
    raw_paths = [V2_AUDIO / f"{nm}.mp3" for nm in seg_names]
    raw_durs = [probe_dur(p) for p in raw_paths]
    total_raw = sum(raw_durs)
    gap = 0.22
    avail_vo = TARGET_DUR - 1.35 - gap * (len(seg_names) - 1)
    tempo = total_raw / avail_vo

    speed_wavs = []
    marks = {}
    cur = 0.0
    for nm, rp in zip(seg_names, raw_paths):
        sw = TMP_DIR / f"{nm}.wav"
        subprocess.run(
            [FFMPEG, "-y", "-i", str(rp), "-af", f"atempo={tempo:.4f},aresample={SR}",
             "-ac", "2", "-ar", str(SR), str(sw)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        sd = probe_dur(sw)
        key = nm.split("-")[0]
        marks[key] = (cur, cur + sd)
        cur += sd + gap
        speed_wavs.append(sw)

    gap_wav = TMP_DIR / "gap.wav"
    with wave.open(str(gap_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(np.zeros(int(gap * SR) * 2, dtype=np.int16).tobytes())

    lst = TMP_DIR / "concat.txt"
    lines = []
    for i, sw in enumerate(speed_wavs):
        lines.append(f"file '{sw}'")
        if i < len(speed_wavs) - 1:
            lines.append(f"file '{gap_wav}'")
    lst.write_text("\n".join(lines))

    vo_full = TMP_DIR / "vo-full.wav"
    subprocess.run(
        [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(vo_full)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    # Evolving 4-act music + Higgsfield SFX layer
    n = int(TARGET_DUR * SR)
    t = np.arange(n, dtype=np.float32) / SR
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(19)

    s1a, s1b = marks["s1"]
    s2a, s2b = marks["s2"]
    s3a, s3b = marks["s3"]
    s4a, s4b = marks["s4"]
    s5a, s5b = marks["s5"]
    s6a, s6b = marks["s6"]
    s1_mid = s1a + (s1b - s1a) * 0.50
    s2_mid = s2a + (s2b - s2a) * 0.54
    s5_mid = s5a + (s5b - s5a) * 0.45

    # Opening impact slam right at frame 0 (stops scroll!)
    add_sub_boom(L, R, 0.02, 0.28)
    add_pop(L, R, 0.05, 580, 140, 0.14, 0.12)

    # Act 1: Tense midnight pulse + faster urgent clock ticks
    for sec in np.arange(0.0, s2a, 0.45):
        m = (t >= sec) & (t < sec + 0.035)
        if np.any(m):
            tick = synth_note(t[m] - sec, 1950 if int(sec * 2.2) % 2 == 0 else 1420, 110, "ping") * 0.042
            L[m] += tick
            R[m] += tick
    for bar in np.arange(0.0, s2a, 2.0):
        for f in (130.8, 155.6, 196.0):
            p = synth_note(t - bar, f, 0.85, "rhodes") * 0.042
            L += p * 0.85
            R += p * 0.95
        b = synth_note(t - bar, 65.4, 1.35, "bass") * 0.068
        L += b
        R += b

    # Act 2: Curious warm kalimba flip
    scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]
    pat = [0, 2, 4, 3, 5, 4, 2, 1]
    step = 60.0 / 108.0 / 2.0
    i, cur = 0, s2a
    while cur < s3a:
        pl = synth_note(t - cur, scale[pat[i % len(pat)]], 7.0, "pluck") * 0.072
        L += pl * (0.95 if i % 2 == 0 else 0.70)
        R += pl * (0.70 if i % 2 == 0 else 0.95)
        if i % 4 == 0:
            b = synth_note(t - cur, 130.81 if (i // 8) % 2 == 0 else 146.83, 2.9, "bass") * 0.056
            L += b
            R += b
        cur += step
        i += 1

    # Act 3: Driving 118 BPM modern pulse
    beat = 60.0 / 118.0
    i, cur = 0, s3a
    while cur < s6a:
        tl = t - cur
        if i % 2 == 0:
            m = (tl >= 0) & (tl < 0.14)
            tt = tl[m]
            kick = np.sin(2 * math.pi * (120 * np.exp(-tt * 30) + 46) * tt) * np.exp(-tt * 22) * 0.125
            L[m] += kick
            R[m] += kick
        m2 = (tl >= 0) & (tl < 0.036)
        if np.any(m2):
            hat = rng.standard_normal(int(np.sum(m2))).astype(np.float32) * np.exp(-tl[m2] * 100) * 0.034
            L[m2] += hat
            R[m2] += hat
        notes = [293.66, 369.99, 440.0] if (i // 4) % 2 == 0 else [329.63, 415.30, 493.88]
        if i % 2 == 0:
            for f in notes:
                pl = synth_note(tl, f, 8.8, "pluck") * 0.036
                L += pl
                R += pl
        cur += beat
        i += 1

    # Act 4: Warm sunrise Rhodes + shimmer outro
    out_prog = [[261.63, 329.63, 392.00, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63]]
    for idx in range(4):
        bt = s6a + idx * 2.45
        if bt < TARGET_DUR:
            for j, f in enumerate(out_prog[idx % 3]):
                rh = synth_note(t - (bt + j * 0.055), f, 0.52, "rhodes") * 0.06
                L += rh * (0.95 if j % 2 == 0 else 0.72)
                R += rh * (0.72 if j % 2 == 0 else 0.95)

    # Whip-pan whooshes synced to EVERY transition
    cuts = [(s1_mid, 1), (s2a, -1), (s2_mid, 1), (s3a, 1), (s4a, -1), (s5a, 1), (s5_mid, -1), (s6a, 1)]
    for ct, pd in cuts:
        add_whoosh(L, R, t, ct, 0.36, 0.24, pd, rng)
        add_sub_boom(L, R, ct, 0.14)

    # Final loop-whip out
    add_whoosh(L, R, t, TARGET_DUR - 0.18, 0.35, 0.20, 1, rng)

    # Interactive UI SFX: rapid WhatsApp pops in Beat 02
    for idx in range(6):
        pt = s1_mid + 0.18 + idx * 0.58
        add_pop(L, R, pt, 720 + idx * 65, 1180 + idx * 80, 0.13, 0.075)

    # Phone tap click in Beat 04
    add_pop(L, R, s2_mid + 2.25, 1600, 320, 0.18, 0.06)

    # Live sync chimes in Beat 05
    for ri in range(3):
        st = s3a + 0.85 + ri * 0.95
        add_pop(L, R, st, 660 + ri * 110, 990 + ri * 140, 0.11, 0.09)

    # Checklist ticks in Beat 06
    for ii, delay in enumerate((0.95, 2.20, 3.45)):
        ct = s4a + delay
        add_pop(L, R, ct, 540 + ii * 90, 1120 + ii * 140, 0.14, 0.085)

    # PDF laser sweep chime at completion in Beat 07
    add_pop(L, R, s5_mid - 0.35, 880, 1760, 0.13, 0.12)

    # Quiz correct-answer tap + victory sparkle chord in Beat 08
    q_tap = s5_mid + 2.10
    add_pop(L, R, q_tap, 1300, 420, 0.16, 0.05)
    for j, cf in enumerate((523.25, 659.25, 783.99, 1046.50)):
        c = synth_note(t - (q_tap + 0.06 + j * 0.065), cf, 3.2, "chime") * 0.11
        L += c
        R += c

    # Logo reveal shimmer
    for j, cf in enumerate((523.25, 783.99, 1046.50, 1318.51)):
        c = synth_note(t - (s6a + 0.12 + j * 0.07), cf, 2.7, "chime") * 0.10
        L += c
        R += c

    fi, fo = int(0.08 * SR), int(0.65 * SR)
    env = np.ones(n, dtype=np.float32)
    env[:fi] = np.linspace(0, 1, fi)
    env[-fo:] = np.linspace(1, 0, fo)
    stereo = np.clip(np.stack([L * env, R * env], axis=1), -0.98, 0.98)

    bed_wav = TMP_DIR / "bed-v3.wav"
    with wave.open(str(bed_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((stereo * 32767.0).astype(np.int16).tobytes())

    master_m4a = AUDIO_DIR / "master-v3-60s.m4a"
    subprocess.run(
        [
            FFMPEG, "-y", "-i", str(vo_full), "-i", str(bed_wav),
            "-filter_complex",
            f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad,volume=3.8[vo];"
            f"[1:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{TARGET_DUR:.2f},volume=1.75[bed];"
            f"[vo][bed]amix=inputs=2:duration=shortest:dropout_transition=0,"
            f"alimiter=limit=0.92:attack=4:release=55,"
            f"afade=t=out:st={TARGET_DUR - 0.55:.2f}:d=0.55[a]",
            "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
            "-t", f"{TARGET_DUR:.2f}", str(master_m4a),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return master_m4a, marks


# ---------- Higgsfield-style Camera Control Engine ----------
def load_cover_hi(path: Path) -> Image.Image:
    """Oversized 1.38x canvas so Dutch angle tilts, crash zooms & whip pans NEVER clip edges."""
    ow, oh = int(W * 1.38), int(H * 1.38)
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(ow / iw, oh / ih)
    nw, nh = int(iw * sc), int(ih * sc)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0, y0 = (nw - ow) // 2, (nh - oh) // 2
    return im.crop((x0, y0, x0 + ow, y0 + oh))


def camera_shot(src: Image.Image, zoom: float = 1.0, angle_deg: float = 0.0,
                pan_x: float = 0.0, pan_y: float = 0.0) -> Image.Image:
    """Subpixel affine camera move: Dolly/Crash Zoom + Dutch Angle + Handheld Pan."""
    sw, sh = src.size
    rad = math.radians(angle_deg)
    ca = math.cos(rad) / zoom
    sa = math.sin(rad) / zoom
    # Source center offset by pan (in output pixel units scaled)
    cx_src = sw * 0.5 + pan_x * (sw * 0.08)
    cy_src = sh * 0.5 + pan_y * (sh * 0.08)
    cx_dst, cy_dst = W * 0.5, H * 0.5
    a = ca
    b = -sa
    d = sa
    e = ca
    c = cx_src - a * cx_dst - b * cy_dst
    f = cy_src - d * cx_dst - e * cy_dst
    return src.transform((W, H), Image.Transform.AFFINE, (a, b, c, d, e, f),
                         resample=Image.Resampling.BILINEAR).convert("RGBA")


def horizontal_motion_blur(img: Image.Image, strength: int) -> Image.Image:
    """Fast numpy directional whip-pan motion blur."""
    if strength <= 1:
        return img
    arr = np.asarray(img, dtype=np.float32)
    # 1D box blur along x-axis via cumulative sum (O(1) per pixel!)
    k = min(65, strength | 1)
    pad = k // 2
    padded = np.pad(arr, ((0, 0), (pad, pad), (0, 0)), mode="edge")
    cs = np.cumsum(padded, axis=1)
    out = np.empty_like(arr)
    out[:, 0, :] = cs[:, k - 1, :] / k
    out[:, 1:, :] = (cs[:, k:, :] - cs[:, :-k, :]) / k
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode=img.mode)


def add_vgrad(base: Image.Image, top_rgba: tuple, bot_rgba: tuple, th: int = 560, bh: int = 620) -> Image.Image:
    px = np.zeros((H, W, 4), dtype=np.uint8)
    if th > 0:
        px[:th, :, :3] = top_rgba[:3]
        px[:th, :, 3] = np.linspace(top_rgba[3], 0, th).astype(np.uint8)[:, None]
    if bh > 0:
        px[H - bh:, :, :3] = bot_rgba[:3]
        px[H - bh:, :, 3] = np.linspace(0, bot_rgba[3], bh).astype(np.uint8)[:, None]
    return Image.alpha_composite(base, Image.fromarray(px, mode="RGBA"))


def add_edge_vignette_pulse(base: Image.Image, color_rgb: tuple, alpha_max: int) -> Image.Image:
    if alpha_max <= 2:
        return base
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for k in range(5):
        a = int(alpha_max * ((5 - k) / 5.0) ** 1.6)
        w = 18 + k * 16
        od.rectangle((k * 10, k * 10, W - k * 10, H - k * 10),
                     outline=(*color_rgb, a), width=w)
    return Image.alpha_composite(base, ov)


def draw_particles(d: ImageDraw.ImageDraw, t: float, seed: int, count: int, col_rgb: tuple,
                   y_min: int = 120, y_max: int = 1480, speed: float = 55.0, r_max: int = 11):
    rng = np.random.default_rng(seed)
    xs = rng.uniform(40, W - 40, count)
    ys = rng.uniform(y_min, y_max, count)
    rs = rng.uniform(3.5, r_max, count)
    ps = rng.uniform(0, 6.28, count)
    for i in range(count):
        yy = y_min + ((ys[i] - y_min - t * speed * (0.6 + 0.8 * (i % 3) / 2)) % (y_max - y_min))
        xx = xs[i] + math.sin(t * 1.8 + ps[i]) * 26
        alpha = int(110 + 115 * (0.5 + 0.5 * math.sin(t * 3.1 + ps[i])))
        rr = rs[i]
        d.ellipse((xx - rr, yy - rr, xx + rr, yy + rr), fill=(*col_rgb, alpha))


def draw_cursor_tap(d: ImageDraw.ImageDraw, x: float, y: float, tap_age: float, col=(255, 255, 255)):
    """Interactive glowing pointer + expanding tap ripple ring."""
    # Expanding ripple when tapped (0 <= tap_age <= 0.65)
    if 0.0 <= tap_age <= 0.65:
        u = tap_age / 0.65
        rad = 22 + ease_out_cubic(u) * 140
        al = int((1.0 - u) * 235)
        d.ellipse((x - rad, y - rad, x + rad, y + rad), outline=(*col, al), width=max(2, int(10 * (1.0 - u))))
        if u < 0.35:
            r2 = 16 + u * 160
            d.ellipse((x - r2, y - r2, x + r2, y + r2), outline=(255, 255, 255, int((1 - u / 0.35) * 200)), width=4)
    # Soft tactile pointer circle
    press = 0.78 if (0.0 <= tap_age <= 0.14) else 1.0
    rr = int(28 * press)
    d.ellipse((x - rr - 6, y - rr - 6, x + rr + 6, y + rr + 6), fill=(15, 23, 42, 130))
    d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(255, 255, 255, 240), outline=(*col, 255), width=6)
    d.ellipse((x - 7, y - 7, x + 7, y + 7), fill=(*col, 255))


def draw_confetti(d: ImageDraw.ImageDraw, cx: float, cy: float, age: float, seed: int = 99):
    if age < 0 or age > 1.35:
        return
    rng = np.random.default_rng(seed)
    colors = [(16, 185, 129), (251, 191, 36), (99, 102, 241), (255, 107, 74), (255, 255, 255)]
    for i in range(26):
        ang = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(190, 560)
        vx = math.cos(ang) * spd
        vy = math.sin(ang) * spd - 140
        px = cx + vx * age
        py = cy + vy * age + 420 * age * age
        fade = clamp01(1.0 - age / 1.35)
        sz = rng.uniform(7, 15) * (0.4 + 0.6 * fade)
        col = colors[i % len(colors)]
        d.rounded_rectangle((px - sz, py - sz * 0.55, px + sz, py + sz * 0.55),
                            radius=3, fill=(*col, int(255 * fade)))


def pill(d: ImageDraw.ImageDraw, cx: int, y: int, text: str, fnt: ImageFont.FreeTypeFont,
         bg: tuple, fg: tuple, outline: tuple | None = None, px: int = 38, py: int = 16, ow: int = 4):
    tw = d.textlength(text, font=fnt)
    bb = fnt.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=fnt, fill=fg)
    return y1


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int,
               shadow_c=(99, 102, 241, 165)) -> Image.Image:
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", lg.size, shadow_c), (x, y + max(6, size // 13)), lg.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(10, size // 8)))
    out = Image.alpha_composite(canvas, sh)
    out.paste(lg, (x, y), lg)
    return out


def draw_karaoke_caption(d: ImageDraw.ImageDraw, t: float, caps: list):
    """Word-by-word kinetic karaoke highlight captions — HUGE, ultra-legible, zero clutter."""
    f_cap = font(F_PJS_8, 52)
    for s, e, lines, hi_rgb in caps:
        if not (s <= t < e):
            continue
        prog = clamp01((t - s) / max(0.25, (e - s) * 0.90))
        all_words = [w for ln in lines for w in ln.split()]
        total_w = max(1, len(all_words))
        active_idx = min(total_w - 1, int(prog * total_w))

        pop_k = ease_out_back(clamp01((t - s) / 0.18), overshoot=1.35)
        y_off = int((1.0 - min(1.0, pop_k)) * 30)
        y_base = 1520 - (len(lines) * 82) // 2 + y_off

        wi = 0
        for li, ln in enumerate(lines):
            words = ln.split()
            sp_w = d.textlength(" ", font=f_cap)
            word_ws = [d.textlength(w, font=f_cap) for w in words]
            total_px = sum(word_ws) + sp_w * max(0, len(words) - 1)
            ly = y_base + li * 92
            # Dark frosted backing bar for guaranteed contrast on any bright clay frame
            pad_x = 34
            d.rounded_rectangle(((W - total_px) / 2 - pad_x, ly - 14, (W + total_px) / 2 + pad_x, ly + 68),
                                radius=26, fill=(10, 14, 28, 222))
            cx = (W - total_px) / 2
            for w, ww in zip(words, word_ws):
                is_active = (wi == active_idx)
                is_past = (wi < active_idx)
                if is_active:
                    d.rounded_rectangle((cx - 10, ly - 6, cx + ww + 10, ly + 60),
                                        radius=16, fill=(*hi_rgb, 255))
                    fg = (12, 16, 30, 255) if sum(hi_rgb) > 430 else (255, 255, 255, 255)
                elif is_past:
                    fg = (255, 255, 255, 255)
                else:
                    fg = (203, 213, 225, 210)
                d.text((cx, ly), w, font=f_cap, fill=fg)
                cx += ww + sp_w
                wi += 1
        break


def draw_glow_arc_dots(d: ImageDraw.ImageDraw, t: float, pts: list[tuple[int, int]]):
    """Animated glowing energy pulses streaming between phones in Beat 05."""
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        for k in range(3):
            u = (t * 0.95 + i * 0.25 + k * 0.33) % 1.0
            px = x0 + (x1 - x0) * u
            py = y0 + (y1 - y0) * u - math.sin(u * math.pi) * 95
            rr = 11 if k == 0 else 7
            d.ellipse((px - rr - 5, py - rr - 5, px + rr + 5, py + rr + 5), fill=(99, 102, 241, 80))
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
    s1_mid = s1a + (s1b - s1a) * 0.50
    s2_mid = s2a + (s2b - s2a) * 0.54
    s5_mid = s5a + (s5b - s5a) * 0.45
    print(f"Timeline: s1={s1a:.2f}-{s1b:.2f} | s2={s2a:.2f}-{s2b:.2f} | s3={s3a:.2f}-{s3b:.2f} | "
          f"s4={s4a:.2f}-{s4b:.2f} | s5={s5a:.2f}-{s5b:.2f} | s6={s6a:.2f}-{s6b:.2f}", flush=True)

    # Oversized 1.38x high-headroom claymation canvases (zero clipped edges during rotations/zooms!)
    imgs = {
        "panic_clock": load_cover_hi(V2_IMG / "v2-exam-panic-clock.jpg"),
        "panic_phone": load_cover_hi(AB_IMG / "r1-pov-night.jpg"),
        "topper": load_cover_hi(AB_IMG / "r2-topper-class.jpg"),
        "reveal": load_cover_hi(AB_IMG / "r2-phone-reveal.jpg"),
        "sync": load_cover_hi(AB_IMG / "r4-group-sync.jpg"),
        "bag": load_cover_hi(V2_IMG / "v2-bag-packed.jpg"),
        "pdf": load_cover_hi(AB_IMG / "r3-pdf-desk.jpg"),
        "calm_quiz": load_cover_hi(AB_IMG / "r3-timer-calm.jpg"),
        "sorted": load_cover_hi(AB_IMG / "r1-sorted-calm.jpg"),
    }

    # Kinetic karaoke captions (shorter, punchier lines -> faster read -> lower skip rate!)
    captions = [
        (s1a, s1a + 3.4, ["Kal subah PRE-BOARD hai.", "Raat ke 12 bajne wale hain."], (251, 191, 36)),
        (s1a + 3.4, s1_mid, ["Sirf 3 cheezein chahiyein:", "timetable, syllabus, notebooks."], (251, 191, 36)),
        (s1_mid, s1b + 0.1, ["Group chat mein kya mila?", "400 memes + blurred datesheet."], (248, 113, 113)),

        (s2a, s2_mid, ["Toppers yeh sab dimaag mein", "kaise yaad rakhte hain?"], (251, 191, 36)),
        (s2_mid, s2b + 0.1, ["Panic kyun nahi karta?", "Bas ek tap pe phone ghumaya..."], (129, 140, 248)),

        (s3a, s3a + 4.3, ["Ek hi class code.", "Timetable & notices LIVE."], (99, 102, 241)),
        (s3a + 4.3, s3b + 0.1, ["Ek update -> sabko dikhe.", "No 'bhej de bhai'."], (52, 211, 153)),

        (s4a, s4a + 3.9, ["Auto Bag Packer", "+ Deadline Radar."], (52, 211, 153)),
        (s4a + 3.9, s4b + 0.1, ["10 second mein sorted:", "kal kya pack karna hai."], (52, 211, 153)),

        (s5a, s5_mid, ["40-page PDF drop karo...", "NO upload. NO login."], (255, 107, 74)),
        (s5_mid, s5_mid + 3.6, ["Instant MCQ Quiz ready.", "Tap. Check. Master."], (52, 211, 153)),
        (s5_mid + 3.6, s5b + 0.1, ["Timer lagao. Revise karo.", "Aur chain se so jaao."], (129, 140, 248)),

        (s6a, s6a + 3.8, ["Naam hai ClassPulse.", "100% Free. Zero login wall."], (129, 140, 248)),
        (s6a + 3.8, TARGET_DUR + 0.1, ["SAVE karo exam week ke liye —", "us dost ko abhi bhejo!"], (251, 191, 36)),
    ]

    cut_times = [s1_mid, s2a, s2_mid, s3a, s4a, s5a, s5_mid, s6a]

    out_mp4 = OUT_DIR / "classpulse-60s-v3-interactive.mp4"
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

    sample_ts = [0.9, s1_mid + 3.1, s2a + 2.3, s2_mid + 2.35, s3a + 3.2,
                 s4a + 3.8, s5a + 2.6, s5_mid + 2.75, s6a + 2.2, TARGET_DUR - 1.4]
    sample_map = {min(total_frames - 1, int(round(st * FPS))): i for i, st in enumerate(sample_ts)}
    thumbs: list[Image.Image | None] = [None] * len(sample_ts)

    f_mega = font(F_PJS_8, 84)
    f_hook = font(F_PJS_8, 66)
    f_clock = font(F_MONO, 76)
    f_brand = font(F_PJS_8, 86)
    f_ui_xl = font(F_PJS_8, 40)
    f_ui_b = font(F_PJS_8, 34)
    f_ui_m = font(F_PJS_7, 29)
    f_mono_lg = font(F_MONO, 34)
    f_mono_sm = font(F_MONO, 27)
    f_mono_xs = font(F_MONO, 23)

    WHITE = (255, 255, 255, 255)
    INK = (15, 23, 42, 255)

    for fi in range(total_frames):
        t = fi / FPS

        # Determine whip-pan blur/slide strength near every cut + seamless end loop
        whip_blur = 0
        whip_shift = 0.0
        for ct in cut_times:
            dt = t - ct
            if abs(dt) < 0.14:
                u = 1.0 - abs(dt) / 0.14
                whip_blur = max(whip_blur, int(u * 48))
                whip_shift = (1.0 if dt >= 0 else -1.0) * (u ** 1.4) * 2.2

        # Final 0.38s seamless whip zoom back into midnight hook
        loop_u = clamp01((t - (TARGET_DUR - 0.38)) / 0.38)
        if loop_u > 0:
            whip_blur = max(whip_blur, int(loop_u * 42))

        # --- SCENE CAMERA CHOREOGRAPHY (Higgsfield-inspired!) ---
        if t < s1_mid:
            # Beat 01: CRASH ZOOM IN + DUTCH ANGLE + HANDHELD TENSION
            p = t / s1_mid
            crash = 1.0 + 0.24 * ease_out_cubic(min(1.0, t / 0.65)) + 0.08 * p
            tilt = -3.4 * (1.0 - ease_out_cubic(p)) + math.sin(t * 2.7) * 1.15
            shake_x = math.sin(t * 23.0) * 0.06 * (0.4 + 0.6 * p)
            shake_y = math.cos(t * 19.0) * 0.045 * (0.4 + 0.6 * p)
            base = camera_shot(imgs["panic_clock"], zoom=crash, angle_deg=tilt,
                               pan_x=whip_shift + shake_x, pan_y=-0.12 + shake_y)
            base = add_vgrad(base, (6, 8, 22, 232), (6, 8, 22, 225), 680, 620)
            pulse = int(42 + 38 * abs(math.sin(t * 4.4)))
            base = add_edge_vignette_pulse(base, (245, 110, 11), pulse)

        elif t < s2a:
            # Beat 02: WHIP PAN + SNORRICAM SHAKE ON EVERY CHAT POP
            u = (t - s1_mid) / (s2a - s1_mid)
            pop_shake = 0.0
            for idx in range(6):
                pt = s1_mid + 0.18 + idx * 0.58
                if 0 <= t - pt < 0.20:
                    pop_shake += (1.0 - (t - pt) / 0.20) * 0.26 * (1 if idx % 2 == 0 else -1)
            zoom = 1.08 + 0.18 * u + abs(pop_shake) * 0.28
            tilt = pop_shake * 9.5 + math.sin(t * 3.1) * 1.4
            base = camera_shot(imgs["panic_phone"], zoom=zoom, angle_deg=tilt,
                               pan_x=whip_shift + pop_shake * 0.85, pan_y=-0.10)
            base = add_vgrad(base, (34, 6, 12, 220), (8, 8, 20, 235), 760, 620)
            base = add_edge_vignette_pulse(base, (239, 68, 68), int(48 + abs(pop_shake) * 190))

        elif t < s2_mid:
            # Beat 03: GOLDEN-HOUR CONTRAST FLIP + DOLLY ZOOM / VERTIGO SWAY
            u = (t - s2a) / (s2_mid - s2a)
            zoom = 1.02 + 0.22 * ease_in_out(u)
            tilt = math.sin(u * math.pi) * 2.4 - 1.2
            base = camera_shot(imgs["topper"], zoom=zoom, angle_deg=tilt,
                               pan_x=whip_shift - 0.15 + 0.30 * u, pan_y=-0.06)
            base = add_vgrad(base, (46, 22, 4, 150), (22, 14, 6, 215), 420, 560)

        elif t < s3a:
            # Beat 04: ARC PAN RIGHT + PHONE TAP ZOOM BURST
            u = (t - s2_mid) / (s3a - s2_mid)
            tap_t = s2_mid + 2.25
            zoom_burst = ease_out_cubic(clamp01((t - tap_t) / 0.55)) * 0.18
            base = camera_shot(imgs["reveal"], zoom=1.08 + 0.08 * u + zoom_burst,
                               angle_deg=1.8 - 3.6 * u, pan_x=whip_shift + 0.45 * (1.0 - u), pan_y=-0.05)
            base = add_vgrad(base, (18, 16, 48, 155), (12, 14, 34, 215), 400, 560)

        elif t < s4a:
            # Beat 05: SUPER DOLLY IN + ENERGY ARCS
            u = (t - s3a) / (s4a - s3a)
            base = camera_shot(imgs["sync"], zoom=1.02 + 0.20 * ease_in_out(u),
                               angle_deg=math.sin(t * 1.4) * 1.2, pan_x=whip_shift, pan_y=0.04 - 0.08 * u)
            base = add_vgrad(base, (18, 16, 52, 200), (10, 16, 38, 225), 720, 560)

        elif t < s5a:
            # Beat 06: HANDHELD TILT + INTERACTIVE BAG PACKER
            u = (t - s4a) / (s5a - s4a)
            base = camera_shot(imgs["bag"], zoom=1.04 + 0.18 * u,
                               angle_deg=math.sin(t * 2.1) * 1.6, pan_x=whip_shift + math.sin(t * 1.2) * 0.12, pan_y=0.02)
            base = add_vgrad(base, (6, 38, 30, 195), (6, 20, 22, 225), 720, 560)

        elif t < s5_mid:
            # Beat 07: YOYO SPEED-RAMP ZOOM + PDF LASER SCANNER
            u = (t - s5a) / (s5_mid - s5a)
            yoyo = 1.04 + 0.20 * (0.5 - 0.5 * math.cos(u * 2.0 * math.pi)) + 0.06 * math.sin(t * 5.0)
            tilt = math.sin(u * 2.0 * math.pi) * 2.6
            base = camera_shot(imgs["pdf"], zoom=yoyo, angle_deg=tilt, pan_x=whip_shift, pan_y=-0.04)
            base = add_vgrad(base, (175, 52, 26, 195), (22, 16, 42, 225), 600, 560)

        elif t < s6a:
            # Beat 08: BULLET-TIME SWAY + LIVE MCQ TAP + VICTORY POP
            u = (t - s5_mid) / (s6a - s5_mid)
            q_tap = s5_mid + 2.10
            hit_pop = 0.0
            if 0 <= t - q_tap < 0.35:
                hit_pop = math.sin((t - q_tap) / 0.35 * math.pi) * 0.09
            base = camera_shot(imgs["calm_quiz"], zoom=1.04 + 0.12 * u + hit_pop,
                               angle_deg=math.sin(t * 1.5) * 1.5, pan_x=whip_shift, pan_y=-0.04)
            base = add_vgrad(base, (18, 16, 54, 195), (10, 16, 38, 225), 740, 560)

        else:
            # Beat 09–10: SMOOTH DOLLY OUT + LOOP WHIP
            u = (t - s6a) / (TARGET_DUR - s6a)
            zoom = 1.20 - 0.18 * ease_out_cubic(min(1.0, u * 1.4)) + loop_u * 0.34
            base = camera_shot(imgs["sorted"], zoom=zoom, angle_deg=math.sin(t * 1.2) * 1.0,
                               pan_x=whip_shift, pan_y=-0.05)
            base = add_vgrad(base, (10, 18, 44, 212), (10, 16, 38, 232), 780, 620)

        # Apply directional whip-pan blur
        if whip_blur > 2:
            base = horizontal_motion_blur(base, whip_blur)

        d = ImageDraw.Draw(base)

        # ---------- INTERACTIVE OVERLAYS (NO TOP PROGRESS BAR EVER!) ----------
        if t < s1_mid:
            # Live animated midnight countdown clock: 11:52 -> 11:59
            mins = min(59, 52 + int((t / max(0.1, s1_mid)) * 8))
            colon = ":" if int(t * 2.5) % 2 == 0 else " "
            clk_txt = f"11{colon}{mins:02d} PM"
            pill(d, W // 2, 102, "PRE-BOARD KAL SUBAH", f_mono_sm,
                 bg=(185, 28, 28, 240), fg=WHITE, outline=(252, 165, 165, 220), px=38, py=14)
            # Giant glowing live clock
            cw = d.textlength(clk_txt, font=f_clock)
            d.text(((W - cw) / 2 + 4, 198 + 4), clk_txt, font=f_clock, fill=(0, 0, 0, 165))
            d.text(((W - cw) / 2, 198), clk_txt, font=f_clock, fill=(252, 211, 77, 255))
            # Slam-in HUGE hook headline
            k = ease_out_back(clamp01(t / 0.28), overshoot=2.2)
            yo = int((1.0 - min(1.0, k)) * -60)
            h1 = "STOP ASKING"
            h2 = "AT MIDNIGHT."
            d.text(((W - d.textlength(h1, font=f_mega)) / 2, 304 + yo), h1, font=f_mega, fill=WHITE)
            d.text(((W - d.textlength(h2, font=f_hook)) / 2, 404 + yo), h2, font=f_hook, fill=(251, 191, 36, 255))
            draw_particles(d, t, seed=11, count=18, col_rgb=(251, 191, 36), y_min=480, y_max=1380, speed=42, r_max=8)

        elif t < s2a:
            # Live counting unread spam badge + 6 stacking WhatsApp bubbles!
            u = clamp01((t - s1_mid) / max(0.2, s2a - s1_mid))
            unread = min(412, 12 + int(400 * (u ** 0.72)))
            pill(d, W // 2, 92, f"CLASS GROUP  •  {unread}+ UNREAD", f_mono_lg,
                 bg=(220, 38, 38, 245), fg=WHITE, outline=(254, 202, 202, 230), px=40, py=16)
            bubbles = [
                (0.18, "Forwarded: 100 meme stickers (again)", (248, 113, 113)),
                (0.76, "Rohan: bhai chem datesheet fir bhej", (251, 146, 60)),
                (1.34, "Aryan: blurred_photo_final_2.jpg", (248, 113, 113)),
                (1.92, "Unknown: Good morning x 42", (250, 204, 21)),
                (2.50, "Dev: kal holiday hai kya??", (248, 113, 113)),
                (3.08, "Karan: kaunsa chapter aa raha?", (251, 146, 60)),
            ]
            by = 200
            for idx, (dt_s, msg, dot_c) in enumerate(bubbles):
                mt = s1_mid + dt_s
                if t >= mt:
                    mk = ease_out_back(clamp01((t - mt) / 0.22), overshoot=2.0)
                    ox = int((1.0 - mk) * (160 if idx % 2 == 0 else -160))
                    d.rounded_rectangle((46 + ox, by, W - 46 + ox, by + 84), radius=26,
                                        fill=(12, 16, 30, 236), outline=(*dot_c, 225), width=3)
                    d.ellipse((74 + ox, by + 27, 104 + ox, by + 57), fill=(*dot_c, 255))
                    d.text((126 + ox, by + 24), msg, font=f_ui_m, fill=WHITE)
                by += 98

        elif t < s2_mid:
            # Golden hour plot twist + pulsing elastic callout!
            draw_particles(d, t, seed=21, count=22, col_rgb=(254, 240, 138), y_min=160, y_max=1360, speed=36, r_max=13)
            k = ease_out_back(clamp01((t - s2a) / 0.34), overshoot=2.2)
            pulse = 1.0 + 0.045 * math.sin(t * 6.5)
            f_pop = font(F_PJS_8, int(68 * max(0.5, min(1.0, k)) * pulse))
            txt = "WAIT... HOW?!"
            tw = d.textlength(txt, font=f_pop)
            d.rounded_rectangle(((W - tw) / 2 - 44, 118, (W + tw) / 2 + 44, 238), radius=60,
                                fill=(255, 250, 235, 245), outline=(217, 119, 6, 255), width=5)
            d.text(((W - tw) / 2, 138), txt, font=f_pop, fill=(146, 64, 14, 255))

        elif t < s3a:
            # Interactive glowing finger cursor tapping his phone!
            pill(d, W // 2, 102, "WATCH THIS ONE TAP", f_mono_lg,
                 bg=(79, 70, 229, 245), fg=WHITE, outline=(199, 210, 254, 240), px=40, py=16)
            tap_t = s2_mid + 2.25
            move_u = ease_out_cubic(clamp01((t - (s2_mid + 0.7)) / 1.4))
            # Glide toward the phone held on the lower-right side of frame
            cx = 260 + (785 - 260) * move_u
            cy = 1320 + (1010 - 1320) * move_u
            draw_cursor_tap(d, cx, cy, t - tap_t, col=(129, 140, 248))

        elif t < s4a:
            # Interactive Live Syncing Timetable Card (988px WIDE — BIG & BOLD!)
            draw_glow_arc_dots(d, t, [(190, 1180), (420, 1130), (650, 1150), (885, 1195)])
            k = ease_out_back(clamp01((t - s3a) / 0.34), overshoot=1.8)
            yo = int((1.0 - min(1.0, k)) * -120)
            cx0, cy0, cx1, cy1 = 46, 116 + yo, W - 46, 620 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=42,
                                fill=(255, 255, 255, 248), outline=(165, 180, 252, 255), width=5)
            # Header + pulsing green LIVE dot + shimmering code chip
            dot_r = 12 + int(4 * abs(math.sin(t * 5.0)))
            d.ellipse((cx0 + 50 - dot_r, cy0 + 52 - dot_r, cx0 + 50 + dot_r, cy0 + 52 + dot_r),
                      fill=(16, 185, 129, 255))
            d.text((cx0 + 82, cy0 + 34), "CLASS XI-B  •  SYNCING LIVE", font=f_mono_sm, fill=(67, 56, 202, 255))
            d.rounded_rectangle((cx1 - 266, cy0 + 24, cx1 - 32, cy0 + 78), radius=27, fill=(74, 77, 230, 255))
            ct = "CODE: 10-DEMO"
            d.text((cx1 - 149 - d.textlength(ct, font=f_mono_xs) / 2, cy0 + 38), ct, font=f_mono_xs, fill=WHITE)
            rows = [
                ("09:00", "Mathematics • Ch.6", (74, 77, 230), 0.85, "LIVE"),
                ("10:15", "Chemistry Lab Manual", (16, 185, 129), 1.80, "SYNCED"),
                ("12:00", "Pre-board Datesheet", (245, 158, 11), 2.75, "PINNED"),
            ]
            for ri, (rtm, rlbl, rcol, delay, badge) in enumerate(rows):
                ry = cy0 + 114 + ri * 124
                active = (t >= s3a + delay)
                rk = ease_out_cubic(clamp01((t - (s3a + ri * 0.25)) / 0.30))
                rxo = int((1.0 - rk) * 60)
                bg = (236, 253, 245, 255) if (active and ri == 1) else ((241, 245, 255, 255) if active else (248, 250, 252, 255))
                d.rounded_rectangle((cx0 + 34 + rxo, ry, cx1 - 34 + rxo, ry + 102), radius=26,
                                    fill=bg, outline=(*rcol, 190 if active else 60), width=3)
                d.ellipse((cx0 + 62 + rxo, ry + 34, cx0 + 96 + rxo, ry + 68), fill=(*rcol, 255))
                d.text((cx0 + 118 + rxo, ry + 19), rtm, font=f_mono_sm, fill=(71, 85, 105, 255))
                d.text((cx0 + 118 + rxo, ry + 51), rlbl, font=f_ui_b, fill=INK)
                b_txt = badge if active else "SYNC..."
                btw = d.textlength(b_txt, font=f_mono_xs)
                bc = (*rcol, 255) if active else (148, 163, 184, 255)
                bx1 = cx1 - 54 + rxo
                bx0 = bx1 - btw - 36
                d.rounded_rectangle((bx0, ry + 28, bx1, ry + 74), radius=23, fill=bc)
                d.text((bx0 + 18, ry + 39), b_txt, font=f_mono_xs, fill=WHITE)

        elif t < s5a:
            # BIG Interactive Auto-Ticking Bag Packer (988px wide!) with moving cursor + counter!
            k = ease_out_back(clamp01((t - s4a) / 0.34), overshoot=1.8)
            yo = int((1.0 - min(1.0, k)) * -120)
            cx0, cy0, cx1, cy1 = 46, 116 + yo, W - 46, 610 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=42,
                                fill=(255, 255, 255, 248), outline=(110, 231, 183, 255), width=5)
            delays = [0.95, 2.20, 3.45]
            done = sum(1 for dl in delays if t >= s4a + dl)
            d.text((cx0 + 44, cy0 + 34), "TOMORROW'S BAG  •  AUTO-BUILT", font=f_mono_sm, fill=(5, 150, 105, 255))
            c_col = (16, 185, 129, 255) if done == 3 else (15, 23, 42, 255)
            d.rounded_rectangle((cx1 - 220, cy0 + 22, cx1 - 36, cy0 + 80), radius=29, fill=c_col)
            cnt_txt = f"{done}/3 READY" if done == 3 else f"{done}/3 PACKED"
            d.text((cx1 - 196, cy0 + 36), cnt_txt, font=f_mono_xs, fill=WHITE)
            items = [
                ("Chemistry Lab Manual", "SUBMIT TOMORROW"),
                ("Physics Numericals Copy", "PERIOD 2"),
                ("Maths Register + Geometry", "PERIOD 1"),
            ]
            cursor_xy = None
            tap_age = 9.0
            for ii, ((title, sub), dl) in enumerate(zip(items, delays)):
                iy = cy0 + 114 + ii * 124
                checked = t >= s4a + dl
                flash = clamp01(1.0 - (t - (s4a + dl)) / 0.35) if checked else 0.0
                row_bg = (209, 250, 229, 255) if checked else (244, 246, 250, 255)
                d.rounded_rectangle((cx0 + 34, iy, cx1 - 34, iy + 102), radius=26,
                                    fill=row_bg, outline=(16, 185, 129, 220 if checked else 80),
                                    width=4 if flash > 0.2 else 3)
                # Animated checkbox
                d.rounded_rectangle((cx0 + 58, iy + 23, cx0 + 114, iy + 79), radius=16,
                                    fill=(16, 185, 129, 255) if checked else (226, 232, 240, 255))
                if checked:
                    d.line([(cx0 + 70, iy + 51), (cx0 + 82, iy + 65), (cx0 + 102, iy + 37)], fill=WHITE, width=7)
                d.text((cx0 + 138, iy + 14), title, font=f_ui_b, fill=(6, 78, 59, 255) if checked else INK)
                d.text((cx0 + 138, iy + 61), sub, font=f_mono_xs, fill=(5, 150, 105, 255) if checked else (100, 116, 139, 255))
                if ii == min(2, max(0, done if done < 3 else 2)):
                    cursor_xy = (cx0 + 86, iy + 51)
                    tap_age = t - (s4a + dl)
            if cursor_xy is not None and tap_age < 0.35:
                draw_cursor_tap(d, cursor_xy[0], cursor_xy[1], tap_age, col=(16, 185, 129))
            if done == 3:
                draw_confetti(d, W // 2, cy0 + 260, t - (s4a + 3.45), seed=55)

        elif t < s5_mid:
            # BIG Interactive PDF Laser Scanner! (0% -> 100%)
            u = clamp01((t - s5a) / max(0.3, s5_mid - s5a - 0.35))
            pct = int(u * 100)
            draw_particles(d, t, seed=33, count=24, col_rgb=(255, 237, 213), y_min=300, y_max=1380, speed=95, r_max=10)
            pill(d, W // 2, 106, "40-PAGE PDF  TO  INSTANT QUIZ", f_mono_lg,
                 bg=(255, 255, 255, 246), fg=(234, 88, 12, 255), outline=(255, 107, 74, 240), px=42, py=18)
            # Giant scanner card
            cx0, cy0, cx1, cy1 = 110, 230, W - 110, 440
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=38,
                                fill=(15, 23, 42, 234), outline=(255, 138, 101, 255), width=4)
            d.text((cx0 + 42, cy0 + 34), "EXTRACTING QUESTIONS...", font=f_mono_sm, fill=(254, 215, 170, 255))
            p_txt = f"{pct}%"
            pw = d.textlength(p_txt, font=f_clock)
            d.text((cx1 - 44 - pw, cy0 + 24), p_txt, font=f_clock, fill=(52, 211, 153, 255) if pct >= 100 else WHITE)
            # Glowing progress fill bar inside the scanner widget itself (NOT a Reel bar!)
            bx0, by0, bx1, by1 = cx0 + 42, cy0 + 138, cx1 - 42, cy0 + 172
            d.rounded_rectangle((bx0, by0, bx1, by1), radius=17, fill=(51, 65, 85, 255))
            fw = max(24, int((bx1 - bx0) * u))
            d.rounded_rectangle((bx0, by0, bx0 + fw, by1), radius=17, fill=(255, 107, 74, 255))
            # Sweeping horizontal glowing laser line across the claymation pages!
            ly = int(520 + (0.5 + 0.5 * math.sin(t * 4.2)) * 780)
            d.rectangle((70, ly - 16, W - 70, ly + 16), fill=(255, 107, 74, 72))
            d.rectangle((70, ly - 4, W - 70, ly + 4), fill=(255, 247, 237, 245))

        elif t < s6a:
            # BIG Interactive Live MCQ Quiz Widget (988px WIDE!) + Cursor Tap + Emerald Confetti + +100 XP!
            k = ease_out_back(clamp01((t - s5_mid) / 0.34), overshoot=1.8)
            yo = int((1.0 - min(1.0, k)) * -120)
            cx0, cy0, cx1, cy1 = 46, 118 + yo, W - 46, 620 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=42,
                                fill=(255, 255, 255, 248), outline=(199, 210, 254, 255), width=5)
            # Also replace '•' check in headers cleanly (already supported), verify no missing arrow/check glyphs!
            d.text((cx0 + 44, cy0 + 36), "NO UPLOAD  |  OFFLINE QUIZ", font=f_mono_sm, fill=(74, 77, 230, 255))
            # Countdown ring
            rem = max(0.0, 1.0 - (t - s5_mid) / max(0.5, s6a - s5_mid))
            d.ellipse((cx1 - 116, cy0 + 24, cx1 - 44, cy0 + 96), outline=(226, 232, 240, 255), width=8)
            d.arc((cx1 - 116, cy0 + 24, cx1 - 44, cy0 + 96), start=-90, end=-90 + int(360 * rem),
                  fill=(255, 107, 74, 255), width=9)
            d.text((cx0 + 44, cy0 + 114), "Hybridisation of carbon\nin ethene (C2H4)?", font=f_ui_xl, fill=INK)

            q_tap = s5_mid + 2.10
            hit = t >= q_tap
            opts = [("A", "sp³", False), ("B", "sp²", True), ("C", "sp", False)]
            ow = 286
            ox = cx0 + 44
            for code, lbl, is_ok in opts:
                hi = is_ok and hit
                d.rounded_rectangle((ox, cy0 + 276, ox + ow, cy0 + 408), radius=30,
                                    fill=(16, 185, 129, 255) if hi else (241, 245, 249, 255),
                                    outline=(5, 150, 105, 255) if hi else (203, 213, 225, 255), width=5 if hi else 3)
                d.text((ox + 34, cy0 + 318), f"{code}.  {lbl}", font=f_ui_xl, fill=WHITE if hi else INK)
                ox += ow + 22

            # Animated cursor gliding to option B, tapping, then gracefully disappearing so B. sp² reads clean!
            bx = cx0 + 44 + (ow + 22) + ow // 2
            by = cy0 + 342
            glide = ease_out_cubic(clamp01((t - (s5_mid + 0.5)) / 1.45))
            cur_x = (cx0 + 180) + (bx - (cx0 + 180)) * glide
            cur_y = (cy0 + 520) + (by - (cy0 + 520)) * glide
            if t - q_tap < 0.38:
                draw_cursor_tap(d, cur_x, cur_y, t - q_tap, col=(16, 185, 129))

            if hit:
                age = t - q_tap
                draw_confetti(d, bx, by - 30, age, seed=77)
                if age < 2.6:
                    fly = int(ease_out_cubic(clamp01(age / 0.85)) * 42)
                    al = int(255 * clamp01(1.0 - max(0.0, age - 1.5) / 1.1))
                    xp_y = cy0 - 38 - fly
                    d.rounded_rectangle((W // 2 - 118, xp_y, W // 2 + 118, xp_y + 62),
                                        radius=31, fill=(16, 185, 129, al), outline=(255, 255, 255, al), width=3)
                    xp_t = "+100 XP  CORRECT"
                    d.text((W // 2 - d.textlength(xp_t, font=f_mono_xs) / 2, xp_y + 18), xp_t, font=f_mono_xs, fill=(255, 255, 255, al))

        else:
            # BIG Soft-Launch Reveal: 270px breathing 3D clay logo + rotating aura + pulsing Save/Send CTAs!
            u = t - s6a
            k = ease_out_back(clamp01(u / 0.42), overshoot=2.0)
            breathe = 1.0 + 0.04 * math.sin(t * 4.0)
            lg_sz = int(256 * max(0.25, min(1.08, k)) * breathe)

            # Soft glowing aura rings orbiting behind logo
            for ri, rr in enumerate((175, 218)):
                ang = t * (1.8 if ri == 0 else -1.3)
                d.arc((W // 2 - rr, 250 - rr, W // 2 + rr, 250 + rr),
                      start=int(math.degrees(ang)), end=int(math.degrees(ang)) + 110,
                      fill=((129, 140, 248, 175) if ri == 0 else (52, 211, 153, 155)), width=6)

            base = paste_logo(base, logo, W // 2, 250, lg_sz, shadow_c=(99, 102, 241, 185))
            d = ImageDraw.Draw(base)
            bt = "ClassPulse"
            d.text(((W - d.textlength(bt, font=f_brand)) / 2 + 4, 412 + 4), bt, font=f_brand, fill=(0, 0, 0, 140))
            d.text(((W - d.textlength(bt, font=f_brand)) / 2, 412), bt, font=f_brand, fill=WHITE)
            pill(d, W // 2, 536, "FREE  •  CODE: 10-DEMO", f_mono_lg,
                 bg=(15, 23, 42, 240), fg=(167, 243, 208, 255), outline=(52, 211, 153, 235), px=42, py=16)

            # Interactive pulsing SAVE + SEND action chips with crisp vector icons (zero tofu glyphs!)
            if u > 2.2:
                b_pulse = int(6 * math.sin(t * 7.0))
                # Left pill: SAVE FOR EXAMS + drawn bookmark icon
                d.rounded_rectangle((96, 650 + b_pulse, 518, 742 + b_pulse), radius=46,
                                    fill=(251, 191, 36, 250), outline=WHITE, width=4)
                bkx, bky = 136, 680 + b_pulse
                d.polygon([(bkx, bky), (bkx + 22, bky), (bkx + 22, bky + 32), (bkx + 11, bky + 23), (bkx, bky + 32)], fill=INK)
                st_t = "SAVE FOR EXAMS"
                d.text((174, 680 + b_pulse), st_t, font=f_mono_sm, fill=INK)
                # Right pill: SEND TO FRIEND + drawn paper-plane icon
                d.rounded_rectangle((562, 650 - b_pulse, 984, 742 - b_pulse), radius=46,
                                    fill=(74, 77, 230, 250), outline=WHITE, width=4)
                px0, py0 = 602, 696 - b_pulse
                d.polygon([(px0, py0 - 14), (px0 + 28, py0), (px0, py0 + 14), (px0 + 7, py0)], fill=WHITE)
                sh_t = "SEND TO FRIEND"
                d.text((646, 680 - b_pulse), sh_t, font=f_mono_sm, fill=WHITE)

            draw_particles(d, t, seed=88, count=18, col_rgb=(165, 180, 252), y_min=160, y_max=1360, speed=38, r_max=9)

        # Kinetic word-by-word karaoke captions (big & clear on every scene!)
        draw_karaoke_caption(d, t, captions)

        # Minimal bottom URL/handle ONLY on final reveal — zero clutter elsewhere
        if t >= s6a:
            ft = "classpulse-blond.vercel.app"
            d.text(((W - d.textlength(ft, font=f_mono_sm)) / 2, 1775), ft, font=f_mono_sm, fill=(226, 232, 240, 225))

        frame = base.convert("RGB")
        ff.stdin.write(frame.tobytes())
        if fi in sample_map:
            thumbs[sample_map[fi]] = frame.resize((270, 480), Image.Resampling.LANCZOS)

    ff.stdin.close()
    rc = ff.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed rc={rc}")

    sheet = Image.new("RGB", (270 * 5 + 36, 480 * 2 + 56), (10, 12, 22))
    sd = ImageDraw.Draw(sheet)
    labels = ["01 Crash Zoom 11:52", "02 Spam Pop 412+", "03 Vertigo How?!", "04 Tap Ripple", "05 Live Sync Arcs",
              "06 Bag Auto-Tick", "07 PDF Laser 0-100", "08 MCQ +100 XP", "09 270px Clay Logo", "10 Save/Send Pulse"]
    for i, th in enumerate(thumbs):
        if th is None:
            continue
        r, c = divmod(i, 5)
        x, y = c * 276 + 6, r * 504 + 28
        sheet.paste(th, (x, y))
        sd.text((x + 6, y - 20), labels[i], font=font(F_MONO, 13), fill=(226, 232, 240))
    sheet_path = ROOT / "contact-sheet-v3-interactive.jpg"
    sheet.save(sheet_path, quality=92)
    print(f"DONE -> {out_mp4} ({out_mp4.stat().st_size / 1048576:.2f} MB) | SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    main()
