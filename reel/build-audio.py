import json
import math
import os
import random
import struct
import subprocess
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent
AUDIO_DIR = ROOT / "assets" / "audio"
PROC_DIR = ROOT / ".tmp-audio"
PROC_DIR.mkdir(parents=True, exist_ok=True)

FFMPEG = str(ROOT / "node_modules" / "@ffmpeg-installer" / "linux-x64" / "ffmpeg")
FFPROBE = str(ROOT / "node_modules" / "@ffprobe-installer" / "linux-x64" / "ffprobe")

SR = 48000
TARGET_DURATION = 60.0

CLIPS = [
    ("hook", "vo-01-hook.mp3"),
    ("reveal", "vo-02-reveal.mp3"),
    ("timetable", "vo-03-timetable.mp3"),
    ("radar_bag", "vo-04-radar-bag.mp3"),
    ("pdf_quiz", "vo-05-pdf-quiz.mp3"),
    ("chat_digest", "vo-06-chat-digest.mp3"),
    ("cta", "vo-07-cta.mp3"),
]

# Step 1: Trim silence + mild pitch-preserving tempo tightening so all 7 clips fit naturally in ~57s + 3s breathing/outro
def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


raw_total = 0.0
for _, fname in CLIPS:
    raw_total += probe_duration(AUDIO_DIR / fname)

# First measure silence-trimmed duration at 1.0x so tempo is super gentle & natural (~1.08–1.14x!)
def trim_only(src: Path, dst: Path) -> float:
    af = (
        "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.05,"
        "areverse,"
        "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.08,"
        "areverse,"
        "highpass=f=85,"
        "acompressor=threshold=-20dB:ratio=2.5:attack=10:release=120,"
        "alimiter=limit=0.92"
    )
    subprocess.check_call(
        [FFMPEG, "-y", "-i", str(src), "-af", af, "-ar", str(SR), "-ac", "2", str(dst)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return probe_duration(dst)

trimmed_1x_total = 0.0
for key, fname in CLIPS:
    trimmed_1x_total += trim_only(AUDIO_DIR / fname, PROC_DIR / f"{key}_1x.wav")

lead_in = 0.30
gap = 0.40
# Target vo_end ≈ 58.0s (leaving a crisp 2.0s animated outro hold!)
TARGET_VO = 58.0 - lead_in - gap * (len(CLIPS) - 1)
TEMPO = max(1.0, min(1.20, trimmed_1x_total / TARGET_VO))
print(f"Trimmed 1.0x VO total: {trimmed_1x_total:.3f}s -> gentle natural tempo: {TEMPO:.3f}x")

processed = []
for key, fname in CLIPS:
    src = PROC_DIR / f"{key}_1x.wav"
    dst = PROC_DIR / f"{key}.wav"
    subprocess.check_call(
        [FFMPEG, "-y", "-i", str(src), "-af", f"atempo={TEMPO:.4f}", "-ar", str(SR), "-ac", "2", str(dst)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    dur = probe_duration(dst)
    processed.append((key, dst, dur))

trimmed_sum = sum(d for _, _, d in processed)
total_with_gaps = lead_in + trimmed_sum + gap * (len(processed) - 1)
print(f"Final VO sum: {trimmed_sum:.3f}s (vo_end: {total_with_gaps:.3f}s / {TARGET_DURATION:.1f}s)")

# Compute exact scene boundaries (contiguous covering 0.0 -> 60.0s)
t = lead_in
vo_events = []
for key, dst, dur in processed:
    vo_events.append({"id": key, "vo_start": round(t, 3), "vo_end": round(t + dur, 3), "vo_dur": round(dur, 3), "wav": str(dst)})
    t += dur + gap

scenes = []
for i, ev in enumerate(vo_events):
    s_start = 0.0 if i == 0 else round((vo_events[i - 1]["vo_end"] + ev["vo_start"]) / 2.0, 3)
    s_end = TARGET_DURATION if i == len(vo_events) - 1 else round((ev["vo_end"] + vo_events[i + 1]["vo_start"]) / 2.0, 3)
    scenes.append({
        "id": ev["id"],
        "start": s_start,
        "end": s_end,
        "dur": round(s_end - s_start, 3),
        "vo_start": ev["vo_start"],
        "vo_end": ev["vo_end"],
        "vo_dur": ev["vo_dur"],
    })

# Step 2: Synthesize warm copyright-free lo-fi chill beat + soft scene whooshes & chimes (stereo 48kHz)
def read_wav_stereo(path: Path):
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == SR and w.getnchannels() == 2 and w.getsampwidth() == 2
        raw = w.readframes(w.getnframes())
    samples = struct.unpack(f"<{len(raw)//2}h", raw)
    return [samples[i] / 32768.0 for i in range(0, len(samples), 2)], [samples[i + 1] / 32768.0 for i in range(0, len(samples), 2)]

n_samples = int(TARGET_DURATION * SR)
vo_l = [0.0] * n_samples
vo_r = [0.0] * n_samples

for ev in vo_events:
    sl, sr = read_wav_stereo(Path(ev["wav"]))
    idx0 = int(ev["vo_start"] * SR)
    for k in range(min(len(sl), n_samples - idx0)):
        vo_l[idx0 + k] += sl[k]
        vo_r[idx0 + k] += sr[k]

# Smooth ducking envelope based on VO activity
env_vo = [0.0] * n_samples
win = int(0.06 * SR)
step = 240  # 5ms blocks
for b in range(0, n_samples, step):
    end = min(n_samples, b + step)
    peak = 0.0
    for i in range(b, end, 4):
        v = max(abs(vo_l[i]), abs(vo_r[i]))
        if v > peak:
            peak = v
    target = 1.0 if peak > 0.04 else 0.0
    prev = env_vo[b - 1] if b > 0 else 0.0
    coeff = 0.35 if target > prev else 0.08
    val = prev + (target - prev) * coeff
    for i in range(b, end):
        env_vo[i] = val

# Warm lo-fi chords (92 BPM -> beat = 0.652s, bar = 2.609s)
bpm = 92.0
beat_s = 60.0 / bpm
bar_s = beat_s * 4.0
chords = [
    [174.61, 220.00, 261.63, 329.63],  # Fmaj7
    [164.81, 196.00, 246.94, 293.66],  # Em7
    [146.83, 174.61, 220.00, 261.63],  # Dm7
    [130.81, 164.81, 196.00, 246.94],  # Cmaj7
]

rng = random.Random(42)
music_l = [0.0] * n_samples
music_r = [0.0] * n_samples

# Low-pass warm pad + soft plucked bell + subtle kick & brushed hat
for i in range(n_samples):
    t_s = i / SR
    bar_idx = int(t_s / bar_s) % len(chords)
    bar_pos = t_s % bar_s
    beat_pos = t_s % beat_s
    beat_idx = int(t_s / beat_s) % 4

    # Fade in/out master music
    mf = 1.0
    if t_s < 0.8:
        mf = t_s / 0.8
    elif t_s > TARGET_DURATION - 2.2:
        mf = max(0.0, (TARGET_DURATION - t_s) / 2.2)

    # Chord pad envelope (soft attack, gentle swell)
    c_env = min(1.0, bar_pos / 0.14) * (0.72 + 0.28 * math.cos(bar_pos / bar_s * math.pi))
    freqs = chords[bar_idx]
    pad_l = 0.0
    pad_r = 0.0
    for fi, f in enumerate(freqs):
        # Gentle stereo detune warmth
        s1 = math.sin(2.0 * math.pi * f * t_s) + 0.18 * math.sin(2.0 * math.pi * (f * 2.0) * t_s)
        s2 = math.sin(2.0 * math.pi * (f * 1.0018) * t_s) + 0.18 * math.sin(2.0 * math.pi * (f * 2.0036) * t_s)
        pan = 0.3 + 0.4 * (fi / (len(freqs) - 1))
        pad_l += s1 * (1.0 - pan)
        pad_r += s2 * pan
    pad_l *= 0.048 * c_env
    pad_r *= 0.048 * c_env

    # Soft muted Rhodes-like note pluck on beat 1 & 3
    pluck = 0.0
    if beat_idx in (0, 2):
        note_f = freqs[0 if beat_idx == 0 else 2] * 2.0
        pe = math.exp(-beat_pos * 5.2) * min(1.0, beat_pos / 0.01)
        pluck = 0.030 * pe * (math.sin(2.0 * math.pi * note_f * beat_pos) + 0.2 * math.sin(2.0 * math.pi * note_f * 2.0 * beat_pos))

    # Warm subby kick on beat 0 & 2.5 feel (gentle lo-fi)
    kick = 0.0
    k_pos = t_s % (beat_s * 2.0)
    if k_pos < 0.22:
        kf = 52.0 + 78.0 * math.exp(-k_pos * 28.0)
        ke = math.exp(-k_pos * 18.0) * min(1.0, k_pos / 0.004)
        kick = 0.105 * ke * math.sin(2.0 * math.pi * kf * k_pos)

    # Very subtle soft rim/shaker on beat 1 & 3
    hat = 0.0
    h_pos = beat_pos
    if h_pos < 0.055 and beat_idx in (1, 3):
        he = math.exp(-h_pos * 75.0)
        hat = 0.022 * he * (rng.random() * 2.0 - 1.0)

    # Soft dynamic ducking so Hinglish VO is crystal clear
    duck = 0.28 + 0.72 * (1.0 - env_vo[i])
    val_l = (pad_l + pluck + kick + hat) * mf * duck
    val_r = (pad_r + pluck * 0.92 + kick + hat * 0.9) * mf * duck
    music_l[i] = val_l
    music_r[i] = val_r

# Step 3: Crisp transition whooshes at each scene cut + warm sparkle chimes at reveal & CTA
sfx_l = [0.0] * n_samples
sfx_r = [0.0] * n_samples

def add_whoosh(center_s: float):
    dur = 0.34
    start = max(0, int((center_s - dur * 0.5) * SR))
    length = int(dur * SR)
    lp = 0.0
    for k in range(min(length, n_samples - start)):
        u = k / length
        env = math.sin(math.pi * u) ** 2.2
        alpha = 0.04 + 0.22 * u
        lp = lp + alpha * ((rng.random() * 2.0 - 1.0) - lp)
        g = lp * env * 0.14
        sfx_l[start + k] += g * (1.0 - 0.5 * u)
        sfx_r[start + k] += g * (0.5 + 0.5 * u)

def add_chime(start_s: float, notes=(523.25, 659.25, 783.99, 1046.5)):
    for ni, f in enumerate(notes):
        t0 = int((start_s + ni * 0.075) * SR)
        dur = int(0.85 * SR)
        for k in range(min(dur, n_samples - t0)):
            tk = k / SR
            env = math.exp(-tk * 4.5) * min(1.0, tk / 0.008)
            s = 0.045 * env * (math.sin(2.0 * math.pi * f * tk) + 0.25 * math.sin(2.0 * math.pi * f * 2.0 * tk))
            sfx_l[t0 + k] += s * (0.7 if ni % 2 == 0 else 1.0)
            sfx_r[t0 + k] += s * (1.0 if ni % 2 == 0 else 0.7)

for sc in scenes[1:]:
    add_whoosh(sc["start"])
add_chime(scenes[1]["start"] + 0.05)  # ClassPulse reveal sparkle
add_chime(scenes[-1]["start"] + 0.08, (587.33, 739.99, 880.0, 1174.66))  # CTA sparkle

# Mix & write WAV -> encode high-quality AAC M4A
mix_wav = PROC_DIR / "master-mix.wav"
with wave.open(str(mix_wav), "wb") as out:
    out.setnchannels(2)
    out.setsampwidth(2)
    out.setframerate(SR)
    buf = bytearray()
    for i in range(n_samples):
        l = max(-0.98, min(0.98, vo_l[i] * 0.96 + music_l[i] + sfx_l[i]))
        r = max(-0.98, min(0.98, vo_r[i] * 0.96 + music_r[i] + sfx_r[i]))
        buf += struct.pack("<hh", int(l * 32767), int(r * 32767))
    out.writeframes(buf)

master_m4a = AUDIO_DIR / "master-mix.m4a"
subprocess.check_call(
    [
        FFMPEG, "-y", "-i", str(mix_wav),
        "-af", "loudnorm=I=-14:TP=-1.2:LRA=9",
        "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
        str(master_m4a),
    ],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)

# Also save timeline.json for HyperFrames HTML generation
timeline = {
    "duration": TARGET_DURATION,
    "width": 1080,
    "height": 1920,
    "fps": 30,
    "tempo": round(TEMPO, 4),
    "scenes": scenes,
}
(ROOT / "assets" / "timeline.json").write_text(json.dumps(timeline, indent=2))
print("SUCCESS! master-mix.m4a duration:", probe_duration(master_m4a), "s")
print(json.dumps(scenes, indent=2))
