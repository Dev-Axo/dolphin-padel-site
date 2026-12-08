# Dolphin: Padel website preview

A one-page marketing preview for [Dolphin: Padel](https://dolphin.study), the padel tactics app. It's a design mock: the buttons don't go anywhere yet.

The animated backgrounds use the open-source [Shaders](https://github.com/shader-effects-inc/shaders) WebGPU engine (`shaders@5.0.1`), bundled into `vendor/shaders-lite.js` with only the effects this page uses and no telemetry (rebuild with `tools/shaders-lite/build.sh`). Section scenes are created only when you scroll near them. The playable puzzle embed in the hero phone (dolphinpadel.com/p/…) is switched off for now; set `data-live="on"` on `.device` in index.html to bring it back. Browsers without a working WebGPU adapter (iOS before 26, some others) never download the engine: they keep the CSS gradients.

The Shot Lab plays each shot on the app's own 3D court: `assets/lab/<shot>.mp4` (wide, desktop) and `<shot>-m.mp4` (4:5, phones), with a `.webp` poster each. They were rendered frame by frame from the Dolphin: Padel app's QA court scenes (`qa.html`: `drill-cam:<shot>` replays 0-2 for each stroke, the x4 lesson's worked example with `coachCam` for the por 4), so no app UI is in them. Only the picked clip loads, once the section is near the screen. The earlier live WebGPU court is kept in `padel.js` (`lab()`); set `data-lab="shader"` on `#lab` to bring it back.

## Run it locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## What's here

- `index.html`: the whole page (HTML, CSS and shader setup)
- `assets/`: app icon, mascot and App Store screenshots cropped to the phone

Copy, numbers and screenshots come from the App Store listing in `PaloAI-Inc/orca` (`dolphin-padel/docs/appstore/listing.json`).
