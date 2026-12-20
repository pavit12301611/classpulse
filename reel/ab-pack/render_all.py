#!/usr/bin/env python3
"""
Render 4 completely distinct Instagram Reels / YouTube Shorts for ClassPulse A/B testing.
Each reel differs in: theme (dark neon / warm light editorial / bold coral-pop / cozy twilight polaroid),
font personality, frame layout, transition style, music/SFX bed, hook style, and soft-launch CTA trigger.
"""
import json
import math
import os
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
IMG_DIR = ASSETS / "img"
AUDIO_DIR = ASSETS / "audio"
OUT_DIR = ROOT / "renders"
TMP_DIR = Path("/tmp/ab-render-tmp")
OUT_DIR.mkdir(parents=True, exist_ok=True)
TMP_DIR.mkdir(parents=True, exist_ok=True)

FFMPEG = "/tmp/reel-tools/node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
FFPROBE = "/tmp/reel-tools/node_modules/@ffprobe-installer/linux-x64/ffprobe"
LOGO_PATH = Path("/home/user/classpulse/public/logo-mark.png")

W, H, FPS = 1080, 1920, 30
SR = 48000

# Distinct font personalities
F_PJS_8 = "/tmp/fonts/plus-jakarta-sans-latin-800-normal.ttf"
F_PJS_7 = "/tmp/fonts/plus-jakarta-sans-latin-700-normal.ttf"
F_PJS_5 = "/tmp/fonts/plus-jakarta-sans-latin-500-normal.ttf"
F_MONO = "/tmp/fonts/jetbrains-mono-latin-700-normal.ttf"
F_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"


def get_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def ease_out_cubic(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def ease_out_back(x: float) -> float:
    x = max(0.0, min(1.0, x))
    c1 = 1.70158
    c3 = c1 + 1.0
    return 1.0 + c3 * ((x - 1.0) ** 3) + c1 * ((x - 1.0) ** 2)


def ease_in_out(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 3 * x * x - 2 * x * x * x


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def write_wav(path: Path, stereo: np.ndarray):
    stereo = np.clip(stereo, -0.98, 0.98)
    pcm = (stereo * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def synth_note(t_local: np.ndarray, freq: float, decay: float, mode: str = "pluck") -> np.ndarray:
    mask = t_local >= 0
    out = np.zeros_like(t_local)
    tt = t_local[mask]
    if mode == "pluck":
        sig = (np.sin(2 * math.pi * freq * tt) * 0.75 + np.sin(4 * math.pi * freq * tt) * 0.25)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 220))
    elif mode == "rhodes":
        sig = (
            np.sin(2 * math.pi * freq * tt) * 0.7
            + np.sin(4 * math.pi * freq * tt) * 0.22 * np.exp(-tt * 2.4)
            + np.sin(6 * math.pi * freq * tt) * 0.08 * np.exp(-tt * 5.0)
        )
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 55))
    elif mode == "ping":
        sig = np.sin(2 * math.pi * freq * tt) + 0.3 * np.sin(2 * math.pi * freq * 1.5 * tt)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 500))
    elif mode == "bass":
        sig = np.tanh(np.sin(2 * math.pi * freq * tt) * 1.8)
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 90))
    else:  # chime
        sig = np.sin(2 * math.pi * freq * tt) * 0.65 + np.sin(2 * math.pi * freq * 2.0 * tt) * 0.35
        env = np.exp(-tt * decay) * (1 - np.exp(-tt * 350))
    out[mask] = sig * env
    return out


def build_bed(style: str, total_dur: float, out_wav: Path):
    n = int(total_dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(42)

    if style == "dark_night":
        # Moody late-night lo-fi sub + WhatsApp ping SFX in first 8s -> calm mint chord shift at 10.5s
        chords_panic = [[130.8, 155.6, 196.0], [116.5, 146.8, 174.6]]
        chords_calm = [[174.6, 220.0, 261.6], [196.0, 246.9, 293.7]]
        beat_step = 2.0
        for idx in range(int(total_dur / beat_step) + 1):
            t0 = idx * beat_step
            ch = chords_panic[idx % 2] if t0 < 10.2 else chords_calm[idx % 2]
            tl = t - t0
            for j, f in enumerate(ch):
                pad = synth_note(tl, f, 0.85, "rhodes") * 0.045
                L += pad * (0.9 if j == 0 else 0.7)
                R += pad * (0.7 if j == 0 else 0.9)
            L += synth_note(tl, ch[0] / 2, 1.3, "bass") * 0.055
            R += synth_note(tl, ch[0] / 2, 1.3, "bass") * 0.055
        # Subtle notification pings during chaotic chat (2.4s .. 7.8s)
        for pt, pf in [(2.6, 1046), (3.4, 1175), (4.1, 988), (5.2, 1318), (6.3, 1046)]:
            if pt < total_dur:
                p = synth_note(t - pt, pf, 18.0, "ping") * 0.075
                L += p * 0.8
                R += p * 1.0
        # Relief chime at 10.4s
        for ct, cf in [(10.4, 523.25), (10.52, 659.25), (10.64, 783.99)]:
            c = synth_note(t - ct, cf, 3.0, "chime") * 0.09
            L += c
            R += c

    elif style == "light_editorial":
        # Bright sunlit kalimba/marimba pluck groove (104 BPM) + sparkle at phone reveal
        scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33]
        pat = [0, 2, 4, 3, 5, 4, 2, 1]
        step = 60.0 / 104.0 / 2.0
        for i in range(int(total_dur / step) + 1):
            t0 = i * step
            tl = t - t0
            f = scale[pat[i % len(pat)]] * (1.0 if (i // 8) % 2 == 0 else 1.25 if i % 4 == 0 else 1.0)
            sig = synth_note(tl, f, 7.5, "pluck") * 0.068
            pan = 0.35 + 0.3 * ((i % 3) / 2.0)
            L += sig * (1.0 - pan * 0.5)
            R += sig * (0.6 + pan * 0.4)
            if i % 4 == 0:
                b = synth_note(tl, 130.81 if (i // 8) % 2 == 0 else 146.83, 3.2, "bass") * 0.048
                L += b
                R += b
        # Sparkle reveal around 10.8s
        for ct, cf in [(10.8, 784), (10.9, 988), (11.0, 1175), (11.1, 1568)]:
            c = synth_note(t - ct, cf, 4.2, "chime") * 0.08
            L += c
            R += c

    elif style == "pop_coral":
        # Energetic 122 BPM crisp tick/pop percussion + bouncy synth stab + swoosh at PDF->Quiz
        beat = 60.0 / 122.0
        for i in range(int(total_dur / beat) + 1):
            t0 = i * beat
            tl = t - t0
            # Kick punch
            if i % 2 == 0:
                m = (tl >= 0) & (tl < 0.14)
                tt = tl[m]
                kick = np.sin(2 * math.pi * (120 * np.exp(-tt * 28) + 46) * tt) * np.exp(-tt * 22) * 0.14
                L[m] += kick
                R[m] += kick
            # Crisp hi-hat tick
            m2 = (tl >= 0) & (tl < 0.045)
            if np.any(m2):
                hat = rng.standard_normal(int(np.sum(m2))).astype(np.float32) * np.exp(-tl[m2] * 95) * 0.042
                L[m2] += hat
                R[m2] += hat
            # Upbeat chord pluck every 2 beats
            if i % 2 == 0:
                notes = [349.2, 440.0, 523.2] if (i // 4) % 2 == 0 else [392.0, 493.9, 587.3]
                for f in notes:
                    pl = synth_note(tl, f, 10.0, "pluck") * 0.042
                    L += pl
                    R += pl
        # Satisfying swoosh + ding at PDF->Quiz transformation (9.5s)
        m_sw = (t >= 9.0) & (t < 9.75)
        if np.any(m_sw):
            tt = t[m_sw] - 9.0
            noise = rng.standard_normal(int(np.sum(m_sw))).astype(np.float32)
            env = np.sin(math.pi * tt / 0.75) ** 2 * 0.09
            # Simple lowpass moving average
            noise = np.convolve(noise, np.ones(12) / 12.0, mode="same")
            L[m_sw] += noise * env
            R[m_sw] += noise * env
        for ct, cf in [(9.75, 587.3), (9.87, 880.0), (9.99, 1174.7)]:
            c = synth_note(t - ct, cf, 4.0, "chime") * 0.09
            L += c
            R += c

    else:  # founder_2am
        # Cozy rainy-night Rhodes progression + gentle filtered rain hiss
        prog = [
            [220.0, 261.63, 329.63, 392.0],   # Am7
            [174.61, 220.0, 261.63, 329.63],  # Fmaj7
            [196.0, 246.94, 293.66, 392.0],   # G6
            [164.81, 196.0, 246.94, 293.66],  # Em7
        ]
        bar = 2.8
        for i in range(int(total_dur / bar) + 1):
            t0 = i * bar
            tl = t - t0
            ch = prog[i % len(prog)]
            for j, f in enumerate(ch):
                # Soft arpeggiated strum
                note = synth_note(tl - j * 0.08, f, 0.52, "rhodes") * 0.055
                L += note * (0.95 if j % 2 == 0 else 0.72)
                R += note * (0.72 if j % 2 == 0 else 0.95)
        # Soft cozy rain ambience (heavily smoothed noise)
        rain = rng.standard_normal(n).astype(np.float32)
        rain = np.convolve(rain, np.ones(28) / 28.0, mode="same") * 0.025
        rain_r = rng.standard_normal(n).astype(np.float32)
        rain_r = np.convolve(rain_r, np.ones(28) / 28.0, mode="same") * 0.025
        L += rain
        R += rain_r

    # Smooth fade in/out
    fi = min(int(0.4 * SR), n // 6)
    fo = min(int(1.2 * SR), n // 4)
    env = np.ones(n, dtype=np.float32)
    env[:fi] = np.linspace(0, 1, fi)
    env[-fo:] = np.linspace(1, 0, fo)
    stereo = np.stack([L * env, R * env], axis=1)
    write_wav(out_wav, stereo)


def master_audio(vo_mp3: Path, bed_wav: Path, total_dur: float, out_m4a: Path):
    cmd = [
        FFMPEG, "-y",
        "-i", str(vo_mp3),
        "-i", str(bed_wav),
        "-filter_complex",
        f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad,volume=1.35[vo];"
        f"[1:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{total_dur:.3f},volume=0.85[bed];"
        f"[vo][bed]amix=inputs=2:duration=shortest:dropout_transition=0,"
        f"alimiter=limit=0.89:attack=5:release=60,"
        f"afade=t=out:st={max(0.0, total_dur - 0.6):.3f}:d=0.6[a]",
        "-map", "[a]",
        "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
        "-t", f"{total_dur:.3f}",
        str(out_m4a),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def load_cover_img(path: Path, target_w: int = W, target_h: int = H) -> Image.Image:
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    scale = max(target_w / iw, target_h / ih)
    nw, nh = int(iw * scale), int(ih * scale)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x0 = (nw - target_w) // 2
    y0 = (nh - target_h) // 2
    return im.crop((x0, y0, x0 + target_w, y0 + target_h))


def ken_burns(img: Image.Image, progress: float, z0: float = 1.0, z1: float = 1.09,
              px0: float = 0.0, px1: float = 0.0, py0: float = 0.0, py1: float = 0.0,
              tw: int = W, th: int = H) -> Image.Image:
    z = z0 + (z1 - z0) * ease_in_out(progress)
    cw, ch = tw / z, th / z
    cx = tw / 2.0 + (px0 + (px1 - px0) * progress) * tw
    cy = th / 2.0 + (py0 + (py1 - py0) * progress) * th
    x0 = max(0.0, min(tw - cw, cx - cw / 2.0))
    y0 = max(0.0, min(th - ch, cy - ch / 2.0))
    return img.crop((x0, y0, x0 + cw, y0 + ch)).resize((tw, th), Image.Resampling.BILINEAR)


def add_vgrad(base: Image.Image, top_rgba: tuple, bot_rgba: tuple,
              top_h: int = 560, bot_h: int = 620) -> Image.Image:
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = np.zeros((H, W, 4), dtype=np.uint8)
    if top_h > 0:
        a = np.linspace(top_rgba[3], 0, top_h).astype(np.uint8)[:, None]
        px[:top_h, :, 0] = top_rgba[0]
        px[:top_h, :, 1] = top_rgba[1]
        px[:top_h, :, 2] = top_rgba[2]
        px[:top_h, :, 3] = a
    if bot_h > 0:
        a = np.linspace(0, bot_rgba[3], bot_h).astype(np.uint8)[:, None]
        px[H - bot_h:, :, 0] = bot_rgba[0]
        px[H - bot_h:, :, 1] = bot_rgba[1]
        px[H - bot_h:, :, 2] = bot_rgba[2]
        px[H - bot_h:, :, 3] = a
    ov = Image.fromarray(px, mode="RGBA")
    return Image.alpha_composite(base.convert("RGBA"), ov)


def wrap_lines(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        test = (cur + " " + w).strip()
        if draw.textlength(test, font=font) <= max_w or not cur:
            cur = test
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_pill_text(draw: ImageDraw.ImageDraw, cx: int, y: int, text: str,
                   font: ImageFont.FreeTypeFont, bg: tuple, fg: tuple,
                   outline: tuple | None = None, pad_x: int = 34, pad_y: int = 16,
                   radius: int = 999, ow: int = 3):
    tw = draw.textlength(text, font=font)
    bbox = font.getbbox("Ag")
    th = bbox[3] - bbox[1]
    x0 = int(cx - tw / 2 - pad_x)
    x1 = int(cx + tw / 2 + pad_x)
    y0 = int(y)
    y1 = int(y + th + pad_y * 2)
    r = min(radius, (y1 - y0) // 2)
    draw.rounded_rectangle((x0, y0, x1, y1), radius=r, fill=bg, outline=outline, width=ow if outline else 0)
    draw.text((cx - tw / 2, y0 + pad_y - bbox[1]), text, font=font, fill=fg)
    return y1


def paste_logo(canvas: Image.Image, logo: Image.Image, cx: int, cy: int, size: int,
               shadow_rgba: tuple = (67, 56, 202, 110)):
    lg = logo.resize((size, size), Image.Resampling.LANCZOS)
    x, y = int(cx - size / 2), int(cy - size / 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    mask = lg.split()[3]
    tint = Image.new("RGBA", lg.size, shadow_rgba)
    sh.paste(tint, (x, y + max(4, size // 14)), mask)
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(6, size // 9)))
    out = Image.alpha_composite(canvas.convert("RGBA"), sh)
    out.paste(lg, (x, y), lg)
    return out


def active_caption(captions: list[tuple[float, float, str, str]], t: float):
    for s, e, txt, accent in captions:
        if s <= t < e:
            return s, e, txt, accent
    return None


def make_reel_specs(durations: dict[str, float]) -> list[dict]:
    d1, d2, d3, d4 = durations["r1"], durations["r2"], durations["r3"], durations["r4"]
    return [
        {
            "id": "r1-pov-11pm",
            "title": "POV 11:30 PM Meme (Dark Neon)",
            "theme": "dark_night",
            "vo": AUDIO_DIR / "r1-vo.mp3",
            "dur": d1 + 1.5,
            "cut": 10.3,
            "img_a": IMG_DIR / "r1-pov-night.jpg",
            "img_b": IMG_DIR / "r1-sorted-calm.jpg",
            "captions": [
                (0.0,  3.8, "POV: 11:30 PM\nChemistry record submission kal!", "amber"),
                (3.8,  7.7, "Class group khola toh:\n300 jokes + blurred datesheet photo", "red"),
                (7.7, 10.3, "Main bhi aise hi panic karta tha...", "white"),
                (10.3, 14.3, "Phir sab ek hi class code pe\nshift kar diya.", "mint"),
                (14.3, 17.6, "Kal ka bag + deadlines\nek glance mein SORTED.", "mint"),
                (17.6, d1 + 1.5, "Comment  CLASS  likh dena\nlink bhej dunga.", "amber"),
            ],
        },
        {
            "id": "r2-topper-secret",
            "title": "Chill Topper Secret (Warm Light Editorial)",
            "theme": "light_editorial",
            "vo": AUDIO_DIR / "r2-vo.mp3",
            "dur": d2 + 1.5,
            "cut": 10.7,
            "img_a": IMG_DIR / "r2-topper-class.jpg",
            "img_b": IMG_DIR / "r2-phone-reveal.jpg",
            "captions": [
                (0.0,  4.6, "Har class mein ek ladka hai jo\nkabhi nahi puchta: kal kaunsi book?", "gold"),
                (4.6,  8.1, "Pehle lagta tha genius hai...", "ink"),
                (8.1, 10.7, "Phir uske phone pe dekha —", "ink"),
                (10.7, 14.3, "Koi secret coaching app nahi.\nPoori class ka ek live desk.", "indigo"),
                (14.3, 17.5, "Timetable, datesheet, notices —\nsab ek hi jagah.", "gold"),
                (17.5, d2 + 1.5, "Naam ClassPulse hai. Free hai.\nApne topper dost ko tag karo.", "indigo"),
            ],
        },
        {
            "id": "r3-pdf-magic",
            "title": "10s PDF-to-Quiz Magic (Bold Coral Pop)",
            "theme": "pop_coral",
            "vo": AUDIO_DIR / "r3-vo.mp3",
            "dur": d3 + 1.5,
            "cut": 9.6,
            "img_a": IMG_DIR / "r3-pdf-desk.jpg",
            "img_b": IMG_DIR / "r3-timer-calm.jpg",
            "captions": [
                (0.0,  4.3, "40-PAGE PDF\nExam se 1 raat pehle.", "coral"),
                (4.3,  7.2, "Normally banda yahin\nhaar maanta hai.", "white"),
                (7.2,  9.6, "WATCH THIS.", "mint"),
                (9.6, 13.7, "Bina login. Bina upload hue.\nSeedha crisp MCQ quiz ready.", "mint"),
                (13.7, 16.9, "Timer lagao. Revise karo.\nAur chain se so jaao.", "coral"),
                (16.9, d3 + 1.5, "Link bio mein chhoda hai.\nTry karke dekhna.", "indigo"),
            ],
        },
        {
            "id": "r4-founder-2am",
            "title": "Honest 2 AM Builder Log (Twilight Polaroid)",
            "theme": "founder_2am",
            "vo": AUDIO_DIR / "r4-vo.mp3",
            "dur": d4 + 1.5,
            "cut": 11.4,
            "img_a": IMG_DIR / "r4-founder-2am.jpg",
            "img_b": IMG_DIR / "r4-group-sync.jpg",
            "captions": [
                (0.0,  4.1, "Sacch bolun? WhatsApp group mein\nkaam ki baat kabhi milti hi nahi thi.", "amber"),
                (4.1,  8.7, "Memes, random PDFs, aur har raat:\n\"bhai kal ka timetable bhej de\"", "soft"),
                (8.7, 11.4, "Toh maine raat 2 baje\nek chhota experiment banaya.", "indigo"),
                (11.4, 15.6, "Ek hi code se\npoori class live sync.", "indigo"),
                (15.6, 18.6, "Abhi bhi improve kar raha hoon...", "soft"),
                (18.6, d4 + 1.5, "Kaam ka lage toh apne\nclass CR ko bhej dena.", "amber"),
            ],
        },
    ]


def render_frame_r1(spec, t, img_a, img_b, logo) -> Image.Image:
    """DARK NEON NIGHT — WhatsApp panic meme -> calm mint sorted desk + DM keyword CTA."""
    dur, cut = spec["dur"], spec["cut"]
    if t < cut:
        base = ken_burns(img_a, t / cut, 1.0, 1.11, 0.0, 0.0, 0.0, -0.02)
        base = add_vgrad(base, (6, 10, 24, 210), (6, 10, 24, 235), 520, 620)
    else:
        p = (t - cut) / (dur - cut)
        base = ken_burns(img_b, p, 1.06, 1.0, 0.0, 0.0, 0.0, 0.01)
        base = add_vgrad(base, (6, 24, 28, 185), (6, 18, 28, 230), 480, 620)
    # Brief white-mint flash at cut
    if abs(t - cut) < 0.16:
        alpha = int((1.0 - abs(t - cut) / 0.16) * 190)
        base = Image.alpha_composite(base, Image.new("RGBA", (W, H), (190, 255, 235, alpha)))

    d = ImageDraw.Draw(base)
    # Hairline neon top progress bar
    d.rectangle((0, 0, W, 10), fill=(255, 255, 255, 40))
    bar_c = (245, 158, 11, 255) if t < cut else (52, 211, 153, 255)
    d.rectangle((0, 0, int(W * (t / dur)), 10), fill=bar_c)

    # Top monospace clock & status header (huge hook pattern interrupt!)
    f_mono = get_font(F_MONO, 30)
    f_sm = get_font(F_PJS_7, 24)
    if t < cut:
        draw_pill_text(d, W // 2, 76, "11:34 PM  •  312 UNREAD", f_mono,
                       bg=(15, 23, 42, 225), fg=(251, 191, 36, 255),
                       outline=(245, 158, 11, 220), pad_x=34, pad_y=14, ow=3)
    else:
        draw_pill_text(d, W // 2, 76, "11:36 PM  •  ALL SORTED", f_mono,
                       bg=(6, 42, 34, 230), fg=(110, 231, 183, 255),
                       outline=(52, 211, 153, 220), pad_x=34, pad_y=14, ow=3)

    # Floating WhatsApp notification spam bubbles during panic (2.2s - 8.2s)
    bubbles = [
        (2.3, 220, "Class XI-B: Good morning sticker x42"),
        (3.2, 315, "Rohan: bhai datesheet firse bhej na"),
        (4.1, 410, "Aryan: kal chem practical hai kya??"),
        (5.1, 505, "Forwarded: 100 jokes PDF (48 MB)"),
    ]
    f_bub = get_font(F_PJS_7, 24)
    for bt, by, btxt in bubbles:
        if bt <= t < cut - 0.1:
            k = ease_out_back(min(1.0, (t - bt) / 0.28))
            ox = int((1.0 - k) * 90)
            bx0, bx1 = 68 + ox, W - 68 + ox
            d.rounded_rectangle((bx0, by, bx1, by + 76), radius=24,
                                fill=(15, 23, 42, 222), outline=(248, 113, 113, 180), width=2)
            d.ellipse((bx0 + 22, by + 26, bx0 + 46, by + 50), fill=(248, 113, 113, 255))
            d.text((bx0 + 62, by + 22), btxt, font=f_bub, fill=(241, 245, 249, 255))

    # End-card floating transparent 3D clay logo badge (soft launch, not hard sell)
    if t >= dur - 4.4:
        k = ease_out_back(min(1.0, (t - (dur - 4.4)) / 0.38))
        base = paste_logo(base, logo, W // 2, 290, int(116 * max(0.2, k)), shadow_rgba=(52, 211, 153, 110))
        d = ImageDraw.Draw(base)
        draw_pill_text(d, W // 2, 378, "CODE: 10-DEMO  •  FREE", get_font(F_MONO, 24),
                       bg=(15, 23, 42, 230), fg=(167, 243, 208, 255),
                       outline=(52, 211, 153, 190), pad_x=28, pad_y=12, ow=2)

    # Bottom bold kinetic caption
    cap = active_caption(spec["captions"], t)
    if cap:
        s, e, txt, acc = cap
        k = ease_out_cubic(min(1.0, (t - s) / 0.22))
        y_off = int((1.0 - k) * 26)
        colors = {
            "amber": (252, 211, 77, 255),
            "red": (252, 165, 165, 255),
            "mint": (110, 231, 183, 255),
            "white": (248, 250, 252, 255),
        }
        col = colors.get(acc, (255, 255, 255, 255))
        f_cap = get_font(F_PJS_8, 52)
        lines = txt.split("\n")
        total_h = len(lines) * 68
        y0 = 1480 - total_h // 2 + y_off
        for i, ln in enumerate(lines):
            tw = d.textlength(ln, font=f_cap)
            # Soft dark pill backing per line for 100% phone legibility
            x0 = (W - tw) / 2 - 26
            x1 = (W + tw) / 2 + 26
            ly = y0 + i * 74
            d.rounded_rectangle((x0, ly - 8, x1, ly + 62), radius=20, fill=(9, 13, 26, 205))
            d.text(((W - tw) / 2, ly), ln, font=f_cap, fill=col if i == 0 else (248, 250, 252, 255))

    # Tiny subtle watermark footer
    d.text((W // 2 - d.textlength("classpulse", font=f_sm) / 2, 1776),
           "classpulse", font=f_sm, fill=(226, 232, 240, 155))
    return base.convert("RGB")


_CROP_CACHE: dict[tuple, Image.Image] = {}


def load_cover_img_cached(path: Path, target_w: int = W, target_h: int = H) -> Image.Image:
    key = (str(path), target_w, target_h)
    if key not in _CROP_CACHE:
        _CROP_CACHE[key] = load_cover_img(path, target_w, target_h)
    return _CROP_CACHE[key]


_BG_CACHE: dict[str, Image.Image] = {}


def get_r2_base(fx0, fy0, fx1, fy1, fw, fh):
    if "r2" not in _BG_CACHE:
        canvas = Image.new("RGBA", (W, H), (255, 249, 240, 255))
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((fx0, fy0 + 18, fx1, fy1 + 18), radius=48, fill=(120, 72, 18, 42))
        sh = sh.filter(ImageFilter.GaussianBlur(radius=22))
        canvas = Image.alpha_composite(canvas, sh)
        mask = Image.new("L", (fw, fh), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, fw, fh), radius=48, fill=255)
        _BG_CACHE["r2"] = canvas
        _BG_CACHE["r2_mask"] = mask
    return _BG_CACHE["r2"].copy(), _BG_CACHE["r2_mask"]


def render_frame_r2(spec, t, img_a, img_b, logo) -> Image.Image:
    """WARM LIGHT EDITORIAL — Cream sunlit magazine frame + Serif headlines + horizontal wipe."""
    dur, cut = spec["dur"], spec["cut"]
    fx0, fy0, fx1, fy1 = 54, 290, W - 54, 1410
    fw, fh = fx1 - fx0, fy1 - fy0
    canvas, mask = get_r2_base(fx0, fy0, fx1, fy1, fw, fh)

    pic_a = load_cover_img_cached(IMG_DIR / "r2-topper-class.jpg", fw, fh)
    pic_b = load_cover_img_cached(IMG_DIR / "r2-phone-reveal.jpg", fw, fh)
    if t < cut - 0.35:
        pic = ken_burns(pic_a, t / cut, 1.0, 1.08, tw=fw, th=fh)
    elif t > cut + 0.35:
        p = (t - cut) / (dur - cut)
        pic = ken_burns(pic_b, p, 1.06, 1.0, tw=fw, th=fh)
    else:
        # Smooth horizontal slide wipe transition!
        u = ease_in_out((t - (cut - 0.35)) / 0.70)
        pic = Image.new("RGB", (fw, fh))
        sx = int(fw * u)
        pic.paste(pic_a, (-sx, 0))
        pic.paste(pic_b, (fw - sx, 0))

    canvas.paste(pic, (fx0, fy0), mask)
    d = ImageDraw.Draw(canvas)
    # Thin crisp editorial border around photo
    d.rounded_rectangle((fx0, fy0, fx1, fy1), radius=48, outline=(217, 179, 130, 190), width=3)

    # 3-segment golden story progress bars at top
    seg_w = (W - 140) // 3
    for i in range(3):
        sx0 = 54 + i * (seg_w + 16)
        d.rounded_rectangle((sx0, 62, sx0 + seg_w, 72), radius=5, fill=(229, 213, 191, 255))
        seg_p = max(0.0, min(1.0, (t / dur) * 3.0 - i))
        if seg_p > 0:
            d.rounded_rectangle((sx0, 62, sx0 + int(seg_w * seg_p), 72), radius=5, fill=(217, 119, 6, 255))

    # Top editorial masthead & serif kicker
    f_kicker = get_font(F_PJS_8, 22)
    f_serif_top = get_font(F_SERIF, 50)
    ktxt = "CLASSROOM OBSERVATION  •  NO. 02"
    d.text((62, 110), ktxt, font=f_kicker, fill=(180, 83, 9, 255))
    top_title = "The Topper Secret." if t < cut else "Not Genius. Just Synced."
    d.text((62, 152), top_title, font=f_serif_top, fill=(28, 25, 23, 255))

    # Small clean logo chip on top right of photo after reveal
    if t >= cut + 0.3:
        k = ease_out_back(min(1.0, (t - (cut + 0.3)) / 0.35))
        canvas = paste_logo(canvas, logo, W - 134, 172, int(84 * max(0.2, k)), shadow_rgba=(217, 119, 6, 75))
        d = ImageDraw.Draw(canvas)

    # Floating spotlight pill inside bottom of photo on reveal
    if cut + 0.6 <= t <= dur:
        tags = ["Timetable", "Datesheet", "Notices", "Free"]
        f_tag = get_font(F_PJS_8, 22)
        cx_row = W // 2
        total_w = sum(int(d.textlength(tg, font=f_tag)) + 42 for tg in tags) + 12 * (len(tags) - 1)
        x = cx_row - total_w // 2
        for tg in tags:
            tw = int(d.textlength(tg, font=f_tag)) + 42
            d.rounded_rectangle((x, 1300, x + tw, 1358), radius=29,
                                fill=(255, 255, 255, 244), outline=(217, 119, 6, 150), width=2)
            d.text((x + 21, 1315), tg, font=f_tag, fill=(28, 25, 23, 255))
            x += tw + 12

    # Warm bottom caption area (huge clean readability on sunlit cream!)
    cap = active_caption(spec["captions"], t)
    if cap:
        s, e, txt, acc = cap
        k = ease_out_cubic(min(1.0, (t - s) / 0.24))
        y_off = int((1.0 - k) * 20)
        f_cap = get_font(F_SERIF, 42)
        c_map = {
            "gold": (180, 83, 9, 255),
            "indigo": (67, 56, 202, 255),
            "ink": (28, 25, 23, 255),
        }
        col = c_map.get(acc, (28, 25, 23, 255))
        lines = txt.split("\n")
        y0 = 1480 + y_off
        for i, ln in enumerate(lines):
            tw = d.textlength(ln, font=f_cap)
            d.text(((W - tw) / 2, y0 + i * 62), ln, font=f_cap,
                   fill=col if i == 0 else (55, 48, 42, 255))

    # Tag-a-friend soft footer badge
    draw_pill_text(d, W // 2, 1705, "Tag your topper friend", get_font(F_PJS_8, 26),
                   bg=(28, 25, 23, 255), fg=(255, 249, 240, 255), pad_x=42, pad_y=16)
    return canvas.convert("RGB")


def render_frame_r3(spec, t, img_a, img_b, logo) -> Image.Image:
    """BOLD POP CORAL/CREAM — Kinetic slam typography + live MCQ card widget + countdown ring."""
    dur, cut = spec["dur"], spec["cut"]
    if t < cut:
        z = 1.0 + 0.10 * (t / cut)
        base = ken_burns(img_a, t / cut, 1.02, 1.14, 0.0, 0.0, 0.02, -0.02)
        base = add_vgrad(base, (255, 107, 74, 215), (26, 20, 56, 235), 540, 680)
    else:
        p = (t - cut) / (dur - cut)
        # Bouncy scale slam right after cut!
        zoom_in = 1.18 - 0.18 * ease_out_back(min(1.0, (t - cut) / 0.45))
        base = ken_burns(img_b, p, max(1.0, zoom_in), 1.04)
        base = add_vgrad(base, (67, 56, 202, 195), (20, 18, 46, 240), 500, 680)

    d = ImageDraw.Draw(base)

    # Top energetic badge
    if t < cut:
        draw_pill_text(d, W // 2, 86, "40 PAGES  →  10 SECONDS", get_font(F_PJS_8, 28),
                       bg=(255, 255, 255, 248), fg=(234, 88, 12, 255), pad_x=38, pad_y=16)
    else:
        draw_pill_text(d, W // 2, 86, "ZERO LOGIN  •  OFFLINE SAFE", get_font(F_PJS_8, 26),
                       bg=(52, 211, 153, 255), fg=(6, 42, 34, 255), pad_x=36, pad_y=15)

    # Animated live MCQ Quiz card popping in after cut (10.0s .. 17.5s)
    if 10.0 <= t < dur - 3.6:
        k = ease_out_back(min(1.0, (t - 10.0) / 0.38))
        y_slide = int((1.0 - k) * 140)
        cx0, cy0, cx1, cy1 = 96, 230 + y_slide, W - 96, 565 + y_slide
        d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=36,
                            fill=(255, 255, 255, 246), outline=(199, 210, 254, 255), width=4)
        d.text((cx0 + 40, cy0 + 34), "Q1 / 15  •  CHEMISTRY CH.4", font=get_font(F_MONO, 22), fill=(74, 77, 230, 255))
        d.text((cx0 + 40, cy0 + 82), "Hybridisation of carbon in ethene?", font=get_font(F_PJS_8, 34), fill=(15, 23, 42, 255))
        opts = [("A", "sp³", False), ("B", "sp²", True), ("C", "sp", False)]
        ox = cx0 + 40
        for code, lbl, is_ok in opts:
            hi = is_ok and t > 12.2
            d.rounded_rectangle((ox, cy0 + 165, ox + 250, cy0 + 255), radius=24,
                                fill=(16, 185, 129, 255) if hi else (241, 245, 249, 255),
                                outline=(5, 150, 105, 255) if hi else (203, 213, 225, 255), width=3)
            d.text((ox + 26, cy0 + 190), f"{code}.  {lbl}", font=get_font(F_PJS_8, 32),
                   fill=(255, 255, 255, 255) if hi else (30, 41, 59, 255))
            ox += 276
        # Countdown progress ring inside top-right corner of card
        rem = max(0.0, 1.0 - (t - 10.0) / 7.5)
        d.arc((cx1 - 92, cy0 + 24, cx1 - 36, cy0 + 80), start=-90, end=-90 + int(360 * rem),
              fill=(255, 107, 74, 255), width=7)

    # Final soft logo card
    if t >= dur - 3.6:
        k = ease_out_back(min(1.0, (t - (dur - 3.6)) / 0.36))
        base = paste_logo(base, logo, W // 2, 310, int(134 * max(0.2, k)), shadow_rgba=(74, 77, 230, 120))
        d = ImageDraw.Draw(base)
        draw_pill_text(d, W // 2, 405, "SAVE FOR EXAMS  •  LINK IN BIO", get_font(F_PJS_8, 25),
                       bg=(255, 255, 255, 245), fg=(67, 56, 202, 255), pad_x=34, pad_y=14)

    # Kinetic huge slam captions!
    cap = active_caption(spec["captions"], t)
    if cap:
        s, e, txt, acc = cap
        k = ease_out_back(min(1.0, (t - s) / 0.25))
        f_sz = 62 if txt == "WATCH THIS." else 52
        f_cap = get_font(F_PJS_8, f_sz)
        accent_bg = {
            "coral": (255, 107, 74, 255),
            "mint": (16, 185, 129, 255),
            "indigo": (74, 77, 230, 255),
            "white": (15, 23, 42, 235),
        }.get(acc, (15, 23, 42, 235))
        lines = txt.split("\n")
        y0 = 1455 - int((1.0 - min(1.0, k)) * 28)
        for i, ln in enumerate(lines):
            tw = d.textlength(ln, font=f_cap)
            ly = y0 + i * 82
            bg_c = accent_bg if i == 0 else (255, 255, 255, 242)
            fg_c = (255, 255, 255, 255) if i == 0 else (15, 23, 42, 255)
            d.rounded_rectangle(((W - tw) / 2 - 30, ly - 10, (W + tw) / 2 + 30, ly + 66),
                                radius=24, fill=bg_c)
            d.text(((W - tw) / 2, ly), ln, font=f_cap, fill=fg_c)

    # Chunky coral-indigo bottom capsule progress bar
    d.rounded_rectangle((84, 1785, W - 84, 1805), radius=10, fill=(255, 255, 255, 65))
    fill_w = max(20, int((W - 168) * (t / dur)))
    d.rounded_rectangle((84, 1785, 84 + fill_w, 1805), radius=10, fill=(255, 107, 74, 255))
    return base.convert("RGB")


def get_r4_base(px0, py0, px1, py1):
    if "r4" not in _BG_CACHE:
        canvas = Image.new("RGBA", (W, H), (20, 17, 29, 255))
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse((-180, -120, 620, 680), fill=(245, 158, 11, 36))
        ImageDraw.Draw(glow).ellipse((520, 1280, 1320, 2080), fill=(99, 102, 241, 48))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=90))
        canvas = Image.alpha_composite(canvas, glow)
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((px0, py0 + 22, px1, py1 + 22), radius=22, fill=(0, 0, 0, 140))
        sh = sh.filter(ImageFilter.GaussianBlur(radius=28))
        canvas = Image.alpha_composite(canvas, sh)
        ImageDraw.Draw(canvas).rounded_rectangle((px0, py0, px1, py1), radius=22, fill=(248, 244, 236, 255))
        _BG_CACHE["r4"] = canvas
    return _BG_CACHE["r4"].copy()


def render_frame_r4(spec, t, img_a, img_b, logo) -> Image.Image:
    """COZY TWILIGHT POLAROID — Documentary honest 2 AM builder log + soft crossfade."""
    dur, cut = spec["dur"], spec["cut"]
    px0, py0, px1, py1 = 76, 205, W - 76, 1465
    ix0, iy0, ix1, iy1 = px0 + 30, py0 + 30, px1 - 30, py1 - 160
    iw, ih = ix1 - ix0, iy1 - iy0
    canvas = get_r4_base(px0, py0, px1, py1)

    # Crossfade between 2 AM coder & sunrise synced phones
    pic_a = load_cover_img_cached(IMG_DIR / "r4-founder-2am.jpg", iw, ih)
    pic_b = load_cover_img_cached(IMG_DIR / "r4-group-sync.jpg", iw, ih)
    if t < cut - 0.45:
        pic = ken_burns(pic_a, t / cut, 1.0, 1.07, tw=iw, th=ih)
    elif t > cut + 0.45:
        p = (t - cut) / (dur - cut)
        pic = ken_burns(pic_b, p, 1.05, 1.0, tw=iw, th=ih)
    else:
        u = ease_in_out((t - (cut - 0.45)) / 0.90)
        pic = Image.blend(pic_a, pic_b, u)

    canvas.paste(pic, (ix0, iy0))

    # Warm masking-tape strip holding the top of the polaroid!
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle((W // 2 - 120, py0 - 22, W // 2 + 120, py0 + 28), radius=6,
                        fill=(251, 232, 189, 225))
    f_mono = get_font(F_MONO, 22)
    tape_txt = "LOG #01  •  2:14 AM" if t < cut else "EXPERIMENT  •  LIVE"
    tw = d.textlength(tape_txt, font=f_mono)
    d.text((W // 2 - tw / 2, py0 - 9), tape_txt, font=f_mono, fill=(68, 49, 20, 255))

    # Polaroid white chin caption line
    chin_txt = "built in a bedroom, no VC, no hype" if t < cut else "one code. whole class synced."
    f_chin = get_font(F_MONO, 24)
    cw = d.textlength(chin_txt, font=f_chin)
    d.text((ix0 + 10, py1 - 102), chin_txt, font=f_chin, fill=(55, 48, 42, 235))

    # Tiny real transparent clay logo stamped neatly in polaroid chin right corner
    canvas = paste_logo(canvas, logo, ix1 - 54, py1 - 80, 74, shadow_rgba=(67, 56, 202, 85))
    d = ImageDraw.Draw(canvas)

    # Top tiny timeline dots (5 amber dots progressing)
    for i in range(5):
        dx = W // 2 - 64 + i * 32
        active = (t / dur) * 5 >= i
        d.ellipse((dx - 6, 86, dx + 6, 98), fill=(251, 191, 36, 255) if active else (255, 255, 255, 70))

    # Documentary subtitle bar below polaroid
    cap = active_caption(spec["captions"], t)
    if cap:
        s, e, txt, acc = cap
        k = ease_out_cubic(min(1.0, (t - s) / 0.25))
        y_off = int((1.0 - k) * 18)
        f_cap = get_font(F_PJS_7, 44)
        c_map = {
            "amber": (253, 224, 71, 255),
            "indigo": (165, 180, 252, 255),
            "soft": (226, 232, 240, 255),
        }
        col = c_map.get(acc, (248, 250, 252, 255))
        lines = txt.split("\n")
        y0 = 1520 + y_off
        for i, ln in enumerate(lines):
            tw = d.textlength(ln, font=f_cap)
            d.text(((W - tw) / 2, y0 + i * 60), ln, font=f_cap,
                   fill=col if i == 0 else (241, 245, 249, 240))

    # Honest soft-launch footer
    f_ft = get_font(F_MONO, 21)
    ft = "send this to your class CR  →  classpulse-blond.vercel.app"
    d.text((W // 2 - d.textlength(ft, font=f_ft) / 2, 1756), ft, font=f_ft, fill=(165, 180, 252, 190))
    return canvas.convert("RGB")


RENDERERS = {
    "r1-pov-11pm": render_frame_r1,
    "r2-topper-secret": render_frame_r2,
    "r3-pdf-magic": render_frame_r3,
    "r4-founder-2am": render_frame_r4,
}


def render_one(spec: dict, logo: Image.Image) -> tuple[Path, list[Image.Image]]:
    rid = spec["id"]
    dur = spec["dur"]
    total_frames = int(round(dur * FPS))
    bed_wav = TMP_DIR / f"{rid}-bed.wav"
    mix_m4a = AUDIO_DIR / f"{rid}-mix.m4a"
    out_mp4 = OUT_DIR / f"{rid}.mp4"

    print(f"[{rid}] building audio bed ({spec['theme']}, {dur:.2f}s)...", flush=True)
    build_bed(spec["theme"], dur, bed_wav)
    master_audio(spec["vo"], bed_wav, dur, mix_m4a)

    print(f"[{rid}] rendering {total_frames} frames @ {W}x{H} {FPS}fps...", flush=True)
    img_a = load_cover_img(spec["img_a"])
    img_b = load_cover_img(spec["img_b"])
    fn = RENDERERS[rid]

    ff = subprocess.Popen(
        [
            FFMPEG, "-y",
            "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
            "-i", "-",
            "-i", str(mix_m4a),
            "-c:v", "libx264", "-preset", "fast", "-crf", "21",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-c:a", "copy", "-shortest",
            str(out_mp4),
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    sample_ts = [1.5, spec["cut"] - 1.2, spec["cut"] + 2.8, max(0.5, dur - 1.0)]
    sample_idxs = {int(round(st * FPS)): i for i, st in enumerate(sample_ts)}
    samples: list[Image.Image | None] = [None] * 4

    for fidx in range(total_frames):
        t = fidx / FPS
        frame = fn(spec, t, img_a, img_b, logo)
        ff.stdin.write(frame.tobytes())
        if fidx in sample_idxs:
            samples[sample_idxs[fidx]] = frame.resize((270, 480), Image.Resampling.LANCZOS)

    ff.stdin.close()
    rc = ff.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed for {rid} (rc={rc})")

    size_mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"[{rid}] DONE -> {out_mp4} ({size_mb:.2f} MB)", flush=True)
    return out_mp4, [s if s is not None else Image.new("RGB", (270, 480)) for s in samples]


def main():
    logo = Image.open(LOGO_PATH).convert("RGBA")
    durations = {
        "r1": probe_duration(AUDIO_DIR / "r1-vo.mp3"),
        "r2": probe_duration(AUDIO_DIR / "r2-vo.mp3"),
        "r3": probe_duration(AUDIO_DIR / "r3-vo.mp3"),
        "r4": probe_duration(AUDIO_DIR / "r4-vo.mp3"),
    }
    specs = make_reel_specs(durations)

    sheet = Image.new("RGB", (270 * 4 + 30, 480 * 4 + 50), (15, 17, 25))
    sd = ImageDraw.Draw(sheet)
    f_lbl = get_font(F_MONO, 14)

    results = []
    for row, spec in enumerate(specs):
        out_mp4, thumbs = render_one(spec, logo)
        results.append({
            "id": spec["id"],
            "title": spec["title"],
            "theme": spec["theme"],
            "duration_s": round(spec["dur"], 2),
            "bytes": out_mp4.stat().st_size,
            "path": str(out_mp4.relative_to(ROOT.parent.parent)),
        })
        for col, th in enumerate(thumbs):
            x = col * 276 + 6
            y = row * 488 + 26
            sheet.paste(th, (x, y))
        sd.text((10, row * 488 + 6), f"{spec['id']}  [{spec['theme']}]  ({spec['dur']:.1f}s)", font=f_lbl, fill=(226, 232, 240))

    sheet_path = ROOT / "contact-sheet-all-4.jpg"
    sheet.save(sheet_path, quality=92)
    (ROOT / "manifest.json").write_text(json.dumps(results, indent=2))
    print(f"CONTACT SHEET -> {sheet_path}", flush=True)


if __name__ == "__main__":
    main()
