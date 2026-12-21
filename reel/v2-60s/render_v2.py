#!/usr/bin/env python3
"""
ClassPulse v2 — 60-Second High-Retention Storytelling Reel (2026 Research-Backed Structure)
Structure:
  0–12s  : Pattern-interrupt Hook + Stakes (2 cuts + muted-friendly Frame 1 headline + WhatsApp flood)
  12–23s : Curiosity Turning Point (2 cuts: golden-hour topper + phone reveal)
  23–51s : 3-Beat Value Payoff (01 Live Class Code -> 02 Auto Bag Packer -> 03 40-Page PDF -> Instant MCQ Quiz)
  51–60s : Soft Reveal + Real 3D Clay Logo + Save/Send Loop Outro
Specs: 1080x1920, 30fps, exact 60.00s, H.264 yuv420p +faststart, AAC 48kHz stereo (~-15.5 dB mean).
"""
import json
import math
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
AB_IMG = ROOT.parent / "ab-pack" / "assets" / "img"
V2_IMG = ROOT / "assets" / "img"
AUDIO_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "renders"
TMP_DIR = Path("/tmp/v2-60s-tmp")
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
F_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"


def get_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def ease_out_cubic(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def ease_out_back(x: float) -> float:
    x = max(0.0, min(1.0, x))
    c1, c3 = 1.70158, 2.70158
    return 1.0 + c3 * ((x - 1.0) ** 3) + c1 * ((x - 1.0) ** 2)


def ease_in_out(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 3 * x * x - 2 * x * x * x


def probe_dur(p: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(p)], text=True
    ).strip())


def synth_note(tl: np.ndarray, freq: float, decay: float, mode: str = "pluck") -> np.ndarray:
    m = tl >= 0
    out = np.zeros_like(tl)
    tt = tl[m]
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
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 360))
    else:  # bass
        sig = np.tanh(np.sin(2 * math.pi * freq * tt) * 1.6)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 100))
    out[m] = sig * env
    return out


def build_evolving_bed(marks: dict, out_wav: Path):
    """60s evolving dynamic soundtrack aligned to exact story beats."""
    n = int(TARGET_DUR * SR)
    t = np.arange(n, dtype=np.float32) / SR
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(7)

    t_turn = marks["s2"][0]
    t_s1 = marks["s3"][0]
    t_s2 = marks["s4"][0]
    t_s3 = marks["s5"][0]
    t_out = marks["s6"][0]

    # Act 1 (0 -> t_turn): Tense midnight sub + clock ticks + WhatsApp notification pings
    for sec in np.arange(0.0, t_turn, 0.5):
        m = (t >= sec) & (t < sec + 0.04)
        if np.any(m):
            tick = synth_note(t[m] - sec, 1800 if int(sec * 2) % 2 == 0 else 1350, 95, "ping") * 0.032
            L[m] += tick
            R[m] += tick
    for bar in np.arange(0.0, t_turn, 2.0):
        for f in (130.8, 155.6, 196.0):
            p = synth_note(t - bar, f, 0.9, "rhodes") * 0.04
            L += p * 0.85
            R += p * 0.95
        b = synth_note(t - bar, 65.4, 1.4, "bass") * 0.055
        L += b
        R += b
    # Chat spam pings around second half of hook
    t_spam = marks["s1"][0] + (marks["s1"][1] - marks["s1"][0]) * 0.52
    for idx, pf in enumerate([1046, 1175, 988, 1318, 1046]):
        pt = t_spam + idx * 0.72
        if pt < t_turn:
            p = synth_note(t - pt, pf, 18.0, "ping") * 0.075
            L += p * (0.85 if idx % 2 == 0 else 1.0)
            R += p * (1.0 if idx % 2 == 0 else 0.85)

    # Act 2 (t_turn -> t_s1): Curious warm marimba/kalimba lift!
    scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]
    pat = [0, 2, 4, 3, 5, 4, 2, 1]
    step = 60.0 / 106.0 / 2.0
    i = 0
    cur = t_turn
    while cur < t_s1:
        f = scale[pat[i % len(pat)]]
        pl = synth_note(t - cur, f, 7.2, "pluck") * 0.068
        L += pl * (0.95 if i % 2 == 0 else 0.70)
        R += pl * (0.70 if i % 2 == 0 else 0.95)
        if i % 4 == 0:
            b = synth_note(t - cur, 130.81 if (i // 8) % 2 == 0 else 146.83, 3.0, "bass") * 0.05
            L += b
            R += b
        cur += step
        i += 1

    # Act 3 (t_s1 -> t_out): Energetic 114 BPM studio pulse + chime/swoosh on 01/02/03 reveals
    beat = 60.0 / 114.0
    i = 0
    cur = t_s1
    while cur < t_out:
        tl = t - cur
        if i % 2 == 0:
            m = (tl >= 0) & (tl < 0.14)
            tt = tl[m]
            kick = np.sin(2 * math.pi * (115 * np.exp(-tt * 28) + 46) * tt) * np.exp(-tt * 22) * 0.11
            L[m] += kick
            R[m] += kick
        m2 = (tl >= 0) & (tl < 0.04)
        if np.any(m2):
            hat = rng.standard_normal(int(np.sum(m2))).astype(np.float32) * np.exp(-tl[m2] * 95) * 0.032
            L[m2] += hat
            R[m2] += hat
        notes = [293.66, 369.99, 440.0] if (i // 4) % 2 == 0 else [329.63, 415.30, 493.88]
        if i % 2 == 0:
            for f in notes:
                pl = synth_note(tl, f, 9.0, "pluck") * 0.034
                L += pl
                R += pl
        cur += beat
        i += 1

    # Reveal chimes for 01, 02, 03 & PDF flip!
    for rt in (t_turn, t_s1, t_s2, t_s3, t_s3 + 5.2, t_out):
        for j, cf in enumerate((523.25, 659.25, 783.99)):
            c = synth_note(t - (rt + j * 0.09), cf, 3.6, "chime") * 0.085
            L += c
            R += c

    # Act 4 (t_out -> 60s): Soaring warm sunrise Rhodes outro
    out_prog = [[261.63, 329.63, 392.00, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63]]
    for idx in range(4):
        bt = t_out + idx * 2.5
        if bt < TARGET_DUR:
            for j, f in enumerate(out_prog[idx % 3]):
                rh = synth_note(t - (bt + j * 0.06), f, 0.55, "rhodes") * 0.056
                L += rh * (0.95 if j % 2 == 0 else 0.72)
                R += rh * (0.72 if j % 2 == 0 else 0.95)

    fi, fo = int(0.35 * SR), int(1.6 * SR)
    env = np.ones(n, dtype=np.float32)
    env[:fi] = np.linspace(0, 1, fi)
    env[-fo:] = np.linspace(1, 0, fo)
    stereo = np.clip(np.stack([L * env, R * env], axis=1), -0.98, 0.98)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((stereo * 32767.0).astype(np.int16).tobytes())


def build_vo_and_timeline() -> tuple[Path, dict]:
    seg_names = ["s1-hook", "s2-turn", "s3-step1", "s4-step2", "s5-step3", "s6-outro"]
    raw_paths = [AUDIO_DIR / f"{nm}.mp3" for nm in seg_names]
    raw_durs = [probe_dur(p) for p in raw_paths]
    total_raw = sum(raw_durs)
    gap = 0.22
    avail_vo = TARGET_DUR - 1.35 - gap * (len(seg_names) - 1)
    tempo = total_raw / avail_vo
    print(f"raw_vo={total_raw:.2f}s -> tempo={tempo:.3f}x -> target_vo={avail_vo:.2f}s", flush=True)

    speed_wavs = []
    marks = {}
    cur = 0.0
    for idx, (nm, rp) in enumerate(zip(seg_names, raw_paths)):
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
        cur += sd + gap
        speed_wavs.append(sw)

    # Concatenate with exact 0.22s breath gaps via concat filter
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

    bed_wav = TMP_DIR / "bed-60s.wav"
    build_evolving_bed(marks, bed_wav)

    master_m4a = AUDIO_DIR / "master-v2-60s.m4a"
    subprocess.run(
        [
            FFMPEG, "-y", "-i", str(vo_full), "-i", str(bed_wav),
            "-filter_complex",
            f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad,volume=2.9[vo];"
            f"[1:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{TARGET_DUR:.2f},volume=1.55[bed];"
            f"[vo][bed]amix=inputs=2:duration=shortest:dropout_transition=0,"
            f"alimiter=limit=0.89:attack=5:release=60,"
            f"afade=t=out:st={TARGET_DUR - 0.8:.2f}:d=0.8[a]",
            "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
            "-t", f"{TARGET_DUR:.2f}", str(master_m4a),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return master_m4a, marks


def load_cover(path: Path) -> Image.Image:
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(W / iw, H / ih)
    nw, nh = int(iw * sc), int(ih * sc)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0, y0 = (nw - W) // 2, (nh - H) // 2
    return im.crop((x0, y0, x0 + W, y0 + H))


def ken_burns(img: Image.Image, p: float, z0: float = 1.0, z1: float = 1.09, py0: float = 0.0, py1: float = 0.0):
    z = z0 + (z1 - z0) * ease_in_out(p)
    cw, ch = W / z, H / z
    cx, cy = W / 2.0, H / 2.0 + (py0 + (py1 - py0) * p) * H
    x0 = max(0.0, min(W - cw, cx - cw / 2.0))
    y0 = max(0.0, min(H - ch, cy - ch / 2.0))
    return img.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.Resampling.BILINEAR)


def add_vgrad(base: Image.Image, top_rgba: tuple, bot_rgba: tuple, th: int = 540, bh: int = 640) -> Image.Image:
    px = np.zeros((H, W, 4), dtype=np.uint8)
    if th > 0:
        px[:th, :, :3] = top_rgba[:3]
        px[:th, :, 3] = np.linspace(top_rgba[3], 0, th).astype(np.uint8)[:, None]
    if bh > 0:
        px[H - bh:, :, :3] = bot_rgba[:3]
        px[H - bh:, :, 3] = np.linspace(0, bot_rgba[3], bh).astype(np.uint8)[:, None]
    return Image.alpha_composite(base.convert("RGBA"), Image.fromarray(px, mode="RGBA"))


def pill(d: ImageDraw.ImageDraw, cx: int, y: int, text: str, font: ImageFont.FreeTypeFont,
         bg: tuple, fg: tuple, outline: tuple | None = None, px: int = 34, py: int = 15, ow: int = 3):
    tw = d.textlength(text, font=font)
    bb = font.getbbox("Ag")
    th = bb[3] - bb[1]
    x0, x1 = int(cx - tw / 2 - px), int(cx + tw / 2 + px)
    y0, y1 = int(y), int(y + th + py * 2)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=bg, outline=outline, width=ow if outline else 0)
    d.text((cx - tw / 2, y0 + py - bb[1]), text, font=font, fill=fg)
    return y1


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int, shadow_c=(74, 77, 230, 120)):
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", lg.size, shadow_c), (x, y + max(4, size // 14)), lg.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(6, size // 9)))
    out = Image.alpha_composite(canvas.convert("RGBA"), sh)
    out.paste(lg, (x, y), lg)
    return out


def draw_captions(d: ImageDraw.ImageDraw, t: float, caps: list[tuple[float, float, str, tuple, tuple]]):
    for s, e, txt, first_bg, first_fg in caps:
        if s <= t < e:
            k = ease_out_cubic(min(1.0, (t - s) / 0.22))
            y_off = int((1.0 - k) * 26)
            f_cap = get_font(F_PJS_8, 48)
            lines = txt.split("\n")
            y0 = 1495 - (len(lines) * 68) // 2 + y_off
            for i, ln in enumerate(lines):
                tw = d.textlength(ln, font=f_cap)
                ly = y0 + i * 76
                bg = first_bg if i == 0 else (15, 23, 42, 218)
                fg = first_fg if i == 0 else (248, 250, 252, 255)
                d.rounded_rectangle(((W - tw) / 2 - 28, ly - 10, (W + tw) / 2 + 28, ly + 62), radius=22, fill=bg)
                d.text(((W - tw) / 2, ly), ln, font=f_cap, fill=fg)
            break


def main():
    logo = Image.open(LOGO_PATH).convert("RGBA")
    master_m4a, marks = build_vo_and_timeline()

    s1a, s1b = marks["s1"]
    s2a, s2b = marks["s2"]
    s3a, s3b = marks["s3"]
    s4a, s4b = marks["s4"]
    s5a, s5b = marks["s5"]
    s6a, s6b = marks["s6"]

    s1_mid = s1a + (s1b - s1a) * 0.50
    s2_mid = s2a + (s2b - s2a) * 0.54
    s5_mid = s5a + (s5b - s5a) * 0.45

    imgs = {
        "panic_clock": load_cover(V2_IMG / "v2-exam-panic-clock.jpg"),
        "panic_phone": load_cover(AB_IMG / "r1-pov-night.jpg"),
        "topper": load_cover(AB_IMG / "r2-topper-class.jpg"),
        "reveal": load_cover(AB_IMG / "r2-phone-reveal.jpg"),
        "sync": load_cover(AB_IMG / "r4-group-sync.jpg"),
        "bag": load_cover(V2_IMG / "v2-bag-packed.jpg"),
        "pdf": load_cover(AB_IMG / "r3-pdf-desk.jpg"),
        "calm_quiz": load_cover(AB_IMG / "r3-timer-calm.jpg"),
        "sorted": load_cover(AB_IMG / "r1-sorted-calm.jpg"),
    }

    AMBER = (245, 158, 11, 245)
    RED = (239, 68, 68, 240)
    INDIGO = (74, 77, 230, 245)
    MINT = (16, 185, 129, 245)
    CORAL = (255, 107, 74, 245)
    DARK = (15, 23, 42, 235)
    WHITE = (255, 255, 255, 255)
    INK = (15, 23, 42, 255)

    # Timed Hinglish captions aligned to the exact tempo-adjusted voiceover
    captions = [
        (s1a, s1a + 3.4, "Kal subah PRE-BOARD hai.\nRaat ke 12 bajne wale hain.", AMBER, INK),
        (s1a + 3.4, s1_mid, "Sirf 3 cheezein chahiyein thi:\ntimetable, syllabus, notebook list.", DARK, (252, 211, 77, 255)),
        (s1_mid, s1b + 0.1, "Group chat mein kya mila?\n400 memes + blurred datesheet.", RED, WHITE),

        (s2a, s2_mid, "Main sochta tha toppers sab\ndimaag mein kaise yaad rakhte hain?", (217, 119, 6, 240), WHITE),
        (s2_mid, s2b + 0.1, "Poocha: panic kyun nahi karta?\nUsne bas apna phone ghumaya...", INDIGO, WHITE),

        (s3a, s3a + 4.3, "01 · Ek hi class code.\nTimetable, datesheet, notices LIVE.", INDIGO, WHITE),
        (s3a + 4.3, s3b + 0.1, "Ek update kare, sabko dikhe.\nNo more 'timetable bhej de'.", MINT, INK),

        (s4a, s4a + 3.9, "02 · Auto Bag Packer\n+ Deadline Radar.", MINT, INK),
        (s4a + 3.9, s4b + 0.1, "10 second mein bilkul clear:\nkal kaunsi book + submission hai.", DARK, (110, 231, 183, 255)),

        (s5a, s5_mid, "03 · Sabse crazy cheez:\n40-page PDF drop karo...", CORAL, WHITE),
        (s5_mid, s5_mid + 3.5, "Bina login. Bina cloud upload.\nInstant MCQ quiz ready.", MINT, INK),
        (s5_mid + 3.5, s5b + 0.1, "Timer lagao. Revise karo.\nAur chain se so jaao.", INDIGO, WHITE),

        (s6a, s6a + 3.8, "Naam hai ClassPulse.\nBilkul free. Zero registration wall.", INDIGO, WHITE),
        (s6a + 3.8, TARGET_DUR + 0.1, "SAVE kar lo exam week ke liye —\nus dost ko bhej do jo abhi puchta hai!", AMBER, INK),
    ]

    # Cut timestamps for crisp visual flash/reset
    cuts = [s1_mid, s2a, s2_mid, s3a, s4a, s5a, s5_mid, s6a]

    out_mp4 = OUT_DIR / "classpulse-60s-story-v2.mp4"
    total_frames = int(round(TARGET_DUR * FPS))
    print(f"Rendering {total_frames} frames -> {out_mp4} ...", flush=True)

    ff = subprocess.Popen(
        [
            FFMPEG, "-y",
            "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
            "-i", "-", "-i", str(master_m4a),
            "-c:v", "libx264", "-preset", "fast", "-crf", "21",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-c:a", "copy", "-shortest", str(out_mp4),
        ],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    sample_ts = [1.5, s1_mid + 2.0, s2a + 2.0, s2_mid + 2.0, s3a + 3.0,
                 s4a + 3.0, s5a + 2.0, s5_mid + 2.5, s6a + 2.5, TARGET_DUR - 1.0]
    sample_map = {min(total_frames - 1, int(round(st * FPS))): i for i, st in enumerate(sample_ts)}
    thumbs: list[Image.Image | None] = [None] * len(sample_ts)

    f_mono_sm = get_font(F_MONO, 26)
    f_mono_xs = get_font(F_MONO, 22)
    f_ui_b = get_font(F_PJS_8, 30)
    f_ui_m = get_font(F_PJS_7, 24)
    f_hook = get_font(F_PJS_8, 56)

    for fi in range(total_frames):
        t = fi / FPS

        # Pick scene visual + unique mood gradient
        if t < s1_mid:
            base = ken_burns(imgs["panic_clock"], t / s1_mid, 1.0, 1.12, 0.0, -0.02)
            base = add_vgrad(base, (6, 10, 26, 225), (6, 10, 26, 235), 580, 620)
            bar_col = (245, 158, 11, 255)
        elif t < s2a:
            base = ken_burns(imgs["panic_phone"], (t - s1_mid) / (s2a - s1_mid), 1.04, 1.14)
            base = add_vgrad(base, (28, 8, 16, 215), (8, 10, 24, 240), 560, 620)
            bar_col = (239, 68, 68, 255)
        elif t < s2_mid:
            base = ken_burns(imgs["topper"], (t - s2a) / (s2_mid - s2a), 1.0, 1.09)
            base = add_vgrad(base, (44, 24, 6, 175), (28, 18, 8, 220), 420, 600)
            bar_col = (251, 191, 36, 255)
        elif t < s3a:
            base = ken_burns(imgs["reveal"], (t - s2_mid) / (s3a - s2_mid), 1.08, 1.0)
            base = add_vgrad(base, (24, 20, 56, 180), (14, 16, 38, 230), 430, 620)
            bar_col = (99, 102, 241, 255)
        elif t < s4a:
            base = ken_burns(imgs["sync"], (t - s3a) / (s4a - s3a), 1.0, 1.08)
            base = add_vgrad(base, (20, 18, 54, 195), (15, 23, 42, 235), 540, 620)
            bar_col = (74, 77, 230, 255)
        elif t < s5a:
            base = ken_burns(imgs["bag"], (t - s4a) / (s5a - s4a), 1.0, 1.09)
            base = add_vgrad(base, (6, 36, 30, 190), (6, 24, 26, 230), 500, 620)
            bar_col = (16, 185, 129, 255)
        elif t < s5_mid:
            base = ken_burns(imgs["pdf"], (t - s5a) / (s5_mid - s5a), 1.0, 1.13)
            base = add_vgrad(base, (180, 62, 34, 205), (26, 18, 48, 235), 500, 620)
            bar_col = (255, 107, 74, 255)
        elif t < s6a:
            z0 = 1.14 - 0.14 * ease_out_back(min(1.0, (t - s5_mid) / 0.42))
            base = ken_burns(imgs["calm_quiz"], (t - s5_mid) / (s6a - s5_mid), max(1.0, z0), 1.05)
            base = add_vgrad(base, (24, 20, 60, 200), (14, 18, 42, 235), 540, 620)
            bar_col = (52, 211, 153, 255)
        else:
            base = ken_burns(imgs["sorted"], (t - s6a) / (TARGET_DUR - s6a), 1.06, 1.0)
            base = add_vgrad(base, (10, 22, 42, 205), (10, 18, 36, 235), 560, 640)
            bar_col = (129, 140, 248, 255)

        # Crisp micro-flash on major cuts
        for ct in cuts:
            if abs(t - ct) < 0.11:
                a = int((1.0 - abs(t - ct) / 0.11) * 140)
                base = Image.alpha_composite(base, Image.new("RGBA", (W, H), (255, 255, 255, a)))

        d = ImageDraw.Draw(base)

        # 6-segment Reels story progress bar at top (shows exact progress -> reduces drop-off!)
        seg_bounds = [0.0, s2a, s3a, s4a, s5a, s6a, TARGET_DUR]
        seg_gap = 10
        seg_w = (W - 96 - seg_gap * 5) // 6
        for si in range(6):
            sx0 = 48 + si * (seg_w + seg_gap)
            d.rounded_rectangle((sx0, 46, sx0 + seg_w, 55), radius=4, fill=(255, 255, 255, 70))
            sp = (t - seg_bounds[si]) / max(0.01, seg_bounds[si + 1] - seg_bounds[si])
            sp = max(0.0, min(1.0, sp))
            if sp > 0:
                d.rounded_rectangle((sx0, 46, sx0 + int(seg_w * sp), 55), radius=4, fill=bar_col)

        # --- Scene-specific dynamic overlays ---
        if t < s1_mid:
            # FRAME 1 THUMB-STOPPING HEADLINE (zero logo, zero "Hey guys"!)
            pill(d, W // 2, 92, "11:52 PM  •  PRE-BOARD KAL", f_mono_sm,
                 bg=(15, 23, 42, 230), fg=(252, 211, 77, 255), outline=(245, 158, 11, 230), px=34, py=13)
            k = ease_out_back(min(1.0, t / 0.35))
            yo = int((1.0 - min(1.0, k)) * 30)
            h_txt = "Stop asking at midnight."
            d.text(((W - d.textlength(h_txt, font=f_hook)) / 2, 196 + yo), h_txt, font=f_hook, fill=WHITE)
            # 3 ticking needs popping in
            needs = [(1.6, "1. Exact timetable"), (2.6, "2. Right syllabus"), (3.5, "3. Notebook list")]
            ny = 292
            for nt, ntxt in needs:
                if t >= nt:
                    nk = ease_out_cubic(min(1.0, (t - nt) / 0.22))
                    ox = int((1.0 - nk) * 50)
                    d.rounded_rectangle((260 + ox, ny, W - 260 + ox, ny + 56), radius=28,
                                        fill=(15, 23, 42, 220), outline=(251, 191, 36, 175), width=2)
                    d.text((310 + ox, ny + 12), ntxt, font=f_ui_m, fill=(254, 243, 199, 255))
                ny += 68

        elif t < s2a:
            pill(d, W // 2, 92, "CLASS GROUP  •  412 UNREAD", f_mono_sm,
                 bg=(69, 10, 10, 230), fg=(252, 165, 165, 255), outline=(239, 68, 68, 220), px=34, py=13)
            msgs = [
                (s1_mid + 0.2, 200, "Forwarded: 100 memes sticker pack"),
                (s1_mid + 1.1, 290, "Rohan: bhai chem datesheet fir bhej"),
                (s1_mid + 2.0, 380, "Aryan: blurred_photo_final_2.jpg"),
                (s1_mid + 2.9, 470, "Unknown: Good morning x42"),
            ]
            for mt, my, mtxt in msgs:
                if t >= mt:
                    mk = ease_out_back(min(1.0, (t - mt) / 0.26))
                    ox = int((1.0 - mk) * 80)
                    d.rounded_rectangle((74 + ox, my, W - 74 + ox, my + 72), radius=22,
                                        fill=(15, 23, 42, 226), outline=(248, 113, 113, 195), width=2)
                    d.ellipse((98 + ox, my + 24, 122 + ox, my + 48), fill=(248, 113, 113, 255))
                    d.text((140 + ox, my + 21), mtxt, font=f_ui_m, fill=WHITE)

        elif t < s2_mid:
            pill(d, W // 2, 92, "THE PLOT TWIST", f_mono_sm,
                 bg=(255, 249, 240, 240), fg=(180, 83, 9, 255), px=34, py=13)

        elif t < s3a:
            pill(d, W // 2, 92, "ONE LOOK AT HIS PHONE", f_mono_sm,
                 bg=(238, 240, 255, 242), fg=(67, 56, 202, 255), px=34, py=13)

        elif t < s4a:
            # Payoff 01: Live Timetable sync card
            pill(d, W // 2, 92, "01 / 03  •  ONE CLASS CODE", f_mono_sm,
                 bg=(74, 77, 230, 245), fg=WHITE, px=34, py=13)
            k = ease_out_back(min(1.0, (t - s3a) / 0.35))
            yo = int((1.0 - k) * 90)
            cx0, cy0, cx1, cy1 = 92, 200 + yo, W - 92, 510 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=34,
                                fill=(255, 255, 255, 246), outline=(199, 210, 254, 255), width=4)
            d.text((cx0 + 36, cy0 + 28), "CLASS XI-B  •  LIVE NOW", font=f_mono_xs, fill=(67, 56, 202, 255))
            rows = [
                ("09:00", "Mathematics  •  Ch.6", (74, 77, 230, 255), "SYNCED"),
                ("10:15", "Chemistry Lab Manual", (16, 185, 129, 255), "UPDATED"),
                ("12:00", "Pre-board Datesheet", (245, 158, 11, 255), "PINNED"),
            ]
            for ri, (rtm, rlbl, rcol, rbadge) in enumerate(rows):
                ry = cy0 + 82 + ri * 70
                d.rounded_rectangle((cx0 + 32, ry, cx1 - 32, ry + 56), radius=18, fill=(244, 246, 252, 255))
                d.ellipse((cx0 + 52, ry + 18, cx0 + 72, ry + 38), fill=rcol)
                d.text((cx0 + 88, ry + 14), f"{rtm}   {rlbl}", font=f_ui_m, fill=INK)
                if t > s3a + 0.8 + ri * 0.5:
                    btw = d.textlength(rbadge, font=f_mono_xs)
                    d.text((cx1 - 54 - btw, ry + 16), rbadge, font=f_mono_xs, fill=rcol)

        elif t < s5a:
            # Payoff 02: Auto Bag Packer & Deadline Radar card
            pill(d, W // 2, 92, "02 / 03  •  10-SEC BAG PACKER", f_mono_sm,
                 bg=(16, 185, 129, 245), fg=(6, 42, 34, 255), px=34, py=13)
            k = ease_out_back(min(1.0, (t - s4a) / 0.35))
            yo = int((1.0 - k) * 90)
            cx0, cy0, cx1, cy1 = 110, 200 + yo, W - 110, 490 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=34,
                                fill=(255, 255, 255, 246), outline=(167, 243, 208, 255), width=4)
            d.text((cx0 + 38, cy0 + 28), "TOMORROW'S BAG  •  AUTO-BUILT", font=f_mono_xs, fill=(5, 150, 105, 255))
            items = [(0.5, "Chemistry Lab Manual (Submit)"), (1.3, "Physics Numericals Copy"), (2.1, "Maths Register + Geometry")]
            for ii, (delay, txt) in enumerate(items):
                iy = cy0 + 80 + ii * 64
                checked = t >= s4a + delay
                d.rounded_rectangle((cx0 + 36, iy, cx0 + 76, iy + 40), radius=12,
                                    fill=(16, 185, 129, 255) if checked else (226, 232, 240, 255))
                if checked:
                    d.line([(cx0 + 46, iy + 20), (cx0 + 54, iy + 29), (cx0 + 67, iy + 12)], fill=WHITE, width=4)
                d.text((cx0 + 96, iy + 6), txt, font=f_ui_m, fill=INK)

        elif t < s5_mid:
            pill(d, W // 2, 92, "03 / 03  •  PDF TO MCQ QUIZ", f_mono_sm,
                 bg=(255, 107, 74, 248), fg=WHITE, px=34, py=13)
            pill(d, W // 2, 186, "40 PAGES  →  ZERO LOGIN", f_ui_b,
                 bg=(255, 255, 255, 245), fg=(234, 88, 12, 255), px=40, py=16)

        elif t < s6a:
            # Payoff 03b: Live animated MCQ Quiz widget + countdown ring
            pill(d, W // 2, 92, "NO UPLOAD  •  OFFLINE SAFE", f_mono_sm,
                 bg=(52, 211, 153, 248), fg=(6, 42, 34, 255), px=34, py=13)
            k = ease_out_back(min(1.0, (t - s5_mid) / 0.36))
            yo = int((1.0 - k) * 110)
            cx0, cy0, cx1, cy1 = 92, 210 + yo, W - 92, 520 + yo
            d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=34,
                                fill=(255, 255, 255, 246), outline=(199, 210, 254, 255), width=4)
            d.text((cx0 + 38, cy0 + 30), "Q1 / 15  •  INSTANT QUIZ", font=f_mono_xs, fill=(74, 77, 230, 255))
            d.text((cx0 + 38, cy0 + 78), "Hybridisation of carbon in ethene?", font=f_ui_b, fill=INK)
            ox = cx0 + 38
            for code, lbl, ok in [("A", "sp³", False), ("B", "sp²", True), ("C", "sp", False)]:
                hi = ok and t > s5_mid + 1.8
                d.rounded_rectangle((ox, cy0 + 155, ox + 252, cy0 + 245), radius=24,
                                    fill=(16, 185, 129, 255) if hi else (241, 245, 249, 255),
                                    outline=(5, 150, 105, 255) if hi else (203, 213, 225, 255), width=3)
                d.text((ox + 28, cy0 + 180), f"{code}.  {lbl}", font=f_ui_b, fill=WHITE if hi else INK)
                ox += 280
            rem = max(0.0, 1.0 - (t - s5_mid) / max(0.5, s6a - s5_mid))
            d.arc((cx1 - 92, cy0 + 22, cx1 - 36, cy0 + 78), start=-90, end=-90 + int(360 * rem),
                  fill=(255, 107, 74, 255), width=7)

        else:
            # Soft launch outro + real transparent 3D clay logo!
            k = ease_out_back(min(1.0, (t - s6a) / 0.42))
            base = paste_logo(base, logo, W // 2, 235, int(146 * max(0.2, k)), shadow_c=(99, 102, 241, 145))
            d = ImageDraw.Draw(base)
            f_brand = get_font(F_PJS_8, 62)
            bt = "ClassPulse"
            d.text(((W - d.textlength(bt, font=f_brand)) / 2, 336), bt, font=f_brand, fill=WHITE)
            pill(d, W // 2, 426, "FREE  •  CODE: 10-DEMO", f_mono_sm,
                 bg=(15, 23, 42, 232), fg=(167, 243, 208, 255), outline=(52, 211, 153, 215), px=34, py=13)
            pill(d, W // 2, 512, "classpulse-blond.vercel.app", f_mono_xs,
                 bg=(255, 255, 255, 235), fg=(67, 56, 202, 255), px=30, py=10)

        # Bottom captions
        draw_captions(d, t, captions)

        # Subtle persistent handle footer (never cluttered)
        ft = "Save for exam week  •  @classpulse" if t < s6a else "No login wall  •  Made for Indian students"
        d.text(((W - d.textlength(ft, font=f_mono_xs)) / 2, 1785), ft, font=f_mono_xs, fill=(226, 232, 240, 175))

        frame = base.convert("RGB")
        ff.stdin.write(frame.tobytes())
        if fi in sample_map:
            thumbs[sample_map[fi]] = frame.resize((270, 480), Image.Resampling.LANCZOS)

    ff.stdin.close()
    rc = ff.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed rc={rc}")

    # Build crisp 5x2 10-beat contact sheet
    sheet = Image.new("RGB", (270 * 5 + 36, 480 * 2 + 56), (12, 14, 24))
    sd = ImageDraw.Draw(sheet)
    labels = ["01 Hook 11:52", "02 Spam Flood", "03 Topper", "04 Reveal", "05 Live Code",
              "06 Bag Packer", "07 40p PDF", "08 Quiz Live", "09 Soft Logo", "10 Loop CTA"]
    for i, th in enumerate(thumbs):
        if th is None:
            continue
        r, c = divmod(i, 5)
        x, y = c * 276 + 6, r * 504 + 28
        sheet.paste(th, (x, y))
        sd.text((x + 6, y - 20), labels[i], font=get_font(F_MONO, 14), fill=(226, 232, 240))
    sheet_path = ROOT / "contact-sheet-v2-60s.jpg"
    sheet.save(sheet_path, quality=92)
    print(f"DONE -> {out_mp4} ({out_mp4.stat().st_size / 1048576:.2f} MB) | SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    main()
