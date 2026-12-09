# Demo video source

`promo.html` is the animated video (20 scenes, 130 s, 1920×1080). Each scene's timing is in the
`SCENES` list at the bottom of the file; the screenshots are in `assets/s/` (demo data only).

| File | What it does |
|---|---|
| `lines.json`, `tts.js`, `el.js` | Voiceover text and the ElevenLabs request (voice "Bella"). `el.js` reads the API key from a private file outside the repository; never put the key in this folder. The generated clips are already in `vo/`, so re-rendering costs no credits. |
| `music-gen.js` | Composes the royalty-free background music (`music.wav`) with the Web Audio API in Chrome. |
| `mix.js` | Places each voice clip at its scene time over the music, with ducking and loudness normalisation (`mix.wav`). |
| `prender.js` | Renders the frames in parallel with Chrome and joins them with the audio into the MP4. |

Requirements: Node.js, `playwright-core`, `ffmpeg-static` and Google Chrome (update the `require` paths in
the scripts to your own `node_modules`). Typical order: `node music-gen.js`, `node mix.js`,
`node prender.js BreathDx-Demo-Video.mp4` (about 3 minutes with 6 workers on a 12-thread CPU).

The finished video is not kept in Git (`*.mp4` is ignored). It is hosted on the landing page at
https://breathdx.netlify.app/downloads/BreathDx-Demo-Video.mp4; to update it, copy the new MP4 to
`landing/downloads/` and redeploy the landing page to Netlify.
