# ClassPulse — 60s Hinglish Reel (HyperFrames Project)

**Deliverable:** `renders/classpulse-60s-hinglish-reel.mp4`
- **Resolution:** `1080×1920` (9:16 vertical — Instagram Reels / YouTube Shorts / WhatsApp Status)
- **Duration:** `60.000s` (`1,800` frames @ `30 fps`)
- **Video:** H.264 (`yuv420p`), rendered locally via [`heygen-com/hyperframes`](https://github.com/heygen-com/hyperframes) (`hyperframes@0.10.57`)
- **Audio:** AAC `48 kHz` stereo (`192 kbps`, `-14 LUFS`), Hinglish voiceover (`voice-00`, `en-IN`) + synthesized ducked lo-fi chord bed + transition whooshes & chimes (`build-audio.py`)

## Re-render locally with HyperFrames

```bash
cd reel
npm install
python3 build-audio.py
npx hyperframes lint
npx hyperframes render --fps 30 --quality standard --no-browser-gpu -o renders/classpulse-60s-hinglish-reel.mp4
```

(If Chrome/ffmpeg aren't on your system `PATH`, set `HYPERFRAMES_BROWSER_PATH`, `HYPERFRAMES_FFMPEG_PATH`, and `HYPERFRAMES_FFPROBE_PATH`.)

## Note on Open Higgsfield (`wide-trace/open-higgsfield`)

[`wide-trace/open-higgsfield`](https://github.com/wide-trace/open-higgsfield) is a Next.js studio UI that calls 38 external paid image/video APIs using your own **`HF_API_BASE_URL` + platform key (`id:secret`) + `OPEN_HIGGSFIELD_READ_WRITE_TOKEN`**. Because no Higgsfield API credentials are configured in this sandbox, we generated the 7 cohesive vertical 9:16 3D clay scenes locally via `generate_image` (`assets/img/scene-01-chaos.jpg` … `scene-07-cta.jpg`).

To swap in animated video clips generated later in Open Higgsfield (e.g. Seedance / Kling / Wan), replace any `<img class="bg-img" src="./assets/img/scene-XX.jpg" />` inside `index.html` with:

```html
<video class="bg-img" src="./assets/video/scene-XX.mp4" muted playsinline data-start="0"></video>
```

Then re-run `npx hyperframes render`.
