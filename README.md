# Dolphin: Padel website preview

A one-page marketing preview for [Dolphin: Padel](https://dolphin.study), the padel tactics app. It's a design mock: the buttons don't go anywhere yet.

The animated backgrounds use the open-source [Shaders](https://github.com/shader-effects-inc/shaders) WebGPU engine (`shaders@5.0.1`), bundled into `vendor/shaders-lite.js` with only the effects this page uses and no telemetry (rebuild with `tools/shaders-lite/build.sh`). Section scenes are created only when you scroll near them. The playable puzzle embed in the hero phone (dolphinpadel.com/p/…) is switched off for now; set `data-live="on"` on `.device` in index.html to bring it back. Browsers without a working WebGPU adapter (iOS before 26, some others) never download the engine: they keep the CSS gradients, and the Shot Lab shows a still of each shot (`assets/lab/`), rendered from the WebGPU court.

## Run it locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## What's here

- `index.html`: the whole page (HTML, CSS and shader setup)
- `assets/`: app icon, mascot and App Store screenshots cropped to the phone

Copy, numbers and screenshots come from the App Store listing in `PaloAI-Inc/orca` (`dolphin-padel/docs/appstore/listing.json`).
