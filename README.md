# Dolphin: Padel website preview

A one-page marketing preview for [Dolphin: Padel](https://dolphin.study), the padel tactics app. It's a design mock: the buttons don't go anywhere yet.

The animated backgrounds use the open-source [Shaders](https://github.com/shader-effects-inc/shaders) WebGPU engine, loaded from jsDelivr (`shaders@5.0.1`). Browsers without WebGPU get CSS gradients instead.

## Run it locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## What's here

- `index.html`: the whole page (HTML, CSS and shader setup)
- `assets/`: app icon, mascot and App Store screenshots cropped to the phone

Copy, numbers and screenshots come from the App Store listing in `PaloAI-Inc/orca` (`dolphin-padel/docs/appstore/listing.json`).
