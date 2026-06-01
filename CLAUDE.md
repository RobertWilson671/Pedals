# CLAUDE.md — Pedal Board Project

## Overview

A browser-based guitar pedal board. Each pedal lives in its own folder under
`pedals/` and is a standalone page. Shared styling and utilities live in
`shared/`. The home page (`index.html`) is a visual pedalboard that links to
each pedal.

## How to run

The app uses ES modules and microphone access — **cannot be opened as a
`file://` URL**. Serve it locally:

```bash
npx serve .           # then open http://localhost:3000
# or use VS Code Live Server (right-click index.html → Open with Live Server)
```

For mic access over a network use HTTPS (or ngrok/Cloudflare tunnel).

## Project structure

```
Pedals/
├── index.html                  # Home — pedalboard selector
├── shared/
│   ├── css/
│   │   └── pedal-base.css      # Shared visual language (metal body, knobs, LCD, stomps)
│   └── js/
│       └── wav-export.js       # WAV encoder utility (exportWav)
└── pedals/
    └── loop-1/
        ├── index.html          # Loop pedal page (markup only)
        ├── loop1.css           # Loop-1 specific styles
        └── js/
            ├── audio.js        # AudioContext, mic, gain nodes, playback
            ├── metronome.js    # Beat scheduler (visual-only, no audio clicks)
            ├── loops.js        # Loop data store, merge, mixIn, overdub
            ├── ui.js           # Knobs, LEDs, LCD, loop-list DOM helpers
            └── main.js         # State machine — wires everything together
```

## Module dependency graph (no cycles)

```
main.js
  ├── audio.js        (no imports)
  ├── metronome.js    (no imports)
  ├── loops.js        (no imports)
  ├── ui.js           (no imports)
  └── ../../../shared/js/wav-export.js
```

## How to add a new pedal

1. **Create the folder**
   ```
   pedals/your-pedal-name/
   ├── index.html
   ├── your-pedal.css
   └── js/
       ├── audio.js      (or reuse shared audio helpers)
       ├── ui.js
       └── main.js
   ```

2. **Link shared styles** in `index.html`:
   ```html
   <link rel="stylesheet" href="../../shared/css/pedal-base.css">
   <link rel="stylesheet" href="./your-pedal.css">
   ```

3. **Load the entry point** as an ES module:
   ```html
   <script type="module" src="./js/main.js"></script>
   ```

4. **Add a card** on the home page (`index.html`). Copy the `LOOP-1` pedal-card
   block and update the `href`, name, and description.

5. Follow the same module split as Loop-1:
   - `audio.js`  — AudioContext and nodes (no DOM, no state)
   - `ui.js`     — DOM utilities (no audio)
   - `main.js`   — state machine, wires everything, owns DOM refs

## Key technical notes

- **ES modules** — all `.js` files use `import`/`export`. No bundler required.
- **Web Audio API** — AudioContext must be created inside a user-gesture handler.
- **ScriptProcessorNode** — used for raw sample capture. Deprecated but
  universally supported; migrate to AudioWorklet if latency becomes an issue.
- **Metronome** — uses `AudioContext.currentTime` scheduling (not `setInterval`)
  to prevent drift. No audio click is emitted to avoid mic bleed.
- **WAV export** — 16-bit mono PCM via `shared/js/wav-export.js`.

## Conventions

- Each pedal page is self-contained and navigable via the back button.
- `pedal-base.css` defines only chrome shared by **all** pedals. Colours,
  animations, and layout unique to a pedal go in the pedal's own CSS.
- The `audio` export object in `audio.js` is a plain mutable object so all
  modules share node references without circular imports.
- State machines live entirely in `main.js` — other modules are stateless
  utilities.
