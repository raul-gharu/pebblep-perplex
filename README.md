# Pebble the Penguin - Frostfall Coast

A single-level browser momentum platformer: three connected routes, a snowball chase and a five-hit boss fight against Captain Blubber. Plain JavaScript and HTML5 canvas, no build step, no dependencies, no backend. Built with Perplexity as a staged project (S1-S7).

## Run it
Needs Node 20+ (tests) and Python 3 with `pillow numpy scipy soundfile` plus `ffmpeg` (to generate art and music).
```
python3 tools/gen_assets.py     # pixel art -> assets/*.png
python3 tools/gen_audio.py      # music and sound effects -> assets/audio/
npm run serve                   # then open http://localhost:8080/play.html
```
Pages must be served over http(s); opening the file directly will not work. `index.html` is the developer-only physics lab.

## Controls
Arrows or WASD move (up/down also swim). Space jumps (release early for a short hop). Shift slides while moving and dives when pressed in the air. Esc or P pauses. Keys can be changed in Settings. Touch: on-screen pad or joystick plus JUMP and SLIDE (portrait and landscape). Gamepad: stick or D-pad, A jump, X slide/dive, Start pause.

## Rules
Standard: 3 hearts, 5 lives, a defeat restarts the whole level. Easy: 5 hearts, unlimited lives, respawn at the last checkpoint or boss entry. A life is earned every 100 pebbles (Standard). The boss needs exactly five valid hits (stomp, slide or dive while its weak spot is exposed).

## Tests
`npm test` runs 140+ logic tests (physics, rules, saves, level validator, route bots, boss, flow, input, audio, and a headless run of the page code with a fake browser). `npm run check:assets` and `npm run check:audio` check the generated art and sound. `npm run build` copies the game to `dist/` for static hosting and reports sizes.

## Honest status
Verified in simulation only: nothing has been played in a real browser, on a phone, or with a gamepad, and the art and music have not been judged by a person. Known gaps against the original design: level length is short (route bots finish in 30-45 s; the target was 2-3 minutes), animation frame counts are far below the 132 target, no TypeScript/Phaser/ESLint/Playwright (changed stack by agreement), no real-device or cross-browser testing, no performance profiling. See `docs/testing.md`.

## Hosting
Static files only. See `docs/deployment.md`. Nothing has been deployed. The working title overlaps a known animated film and no trademark search has been done; see `ASSET_LICENSES.md`.
