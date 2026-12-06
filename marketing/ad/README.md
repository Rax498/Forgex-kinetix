# Kinetix 1-minute ad (9:16)

`kinetix-ad.mp4` is the finished ad: 65 s, 1080x1920, voiceover and captions, real product screens.

| File | What it is |
|---|---|
| `script.json` | The 10 voiceover lines, one per scene |
| `ad.html` | The 10 animated slides; open in Chrome and click to play live with the voice |
| `voice.mjs` | Makes `voice/line<N>.mp3` with Microsoft's Indian English neural voice (no key) |
| `renderpart.cjs` | Renders frames of `ad.html` with headless Chrome (run 3 at once for speed) |
| `mixaudio.cjs` | Places each voice line at its scene start (`voice.wav`) |
| `shots/` | Product screenshots used in the slides |

Rebuild:
```
npm install
node voice.mjs en-IN-NeerjaNeural          # or: node voice.mjs en-IN-NeerjaNeural 0,1  (only lines 0 and 1)
node renderpart.cjs 0 520 9341 & node renderpart.cjs 520 1040 9342 & node renderpart.cjs 1040 1600 9343 & wait
node mixaudio.cjs
npx ffmpeg ... (see mixaudio.cjs / render.cjs for the encode command)
```
If a voice line changes length, update `SPEECH` (and `LEAD`) in `ad.html` and `mixaudio.cjs`.
To use the Sarvam voice later, replace the audio track only; the video does not change.
