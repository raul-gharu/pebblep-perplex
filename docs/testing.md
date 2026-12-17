# Test status (what is verified and what is not)
Run `npm run check` for everything automated. Results below are from the build session on 17 Dec 2026.

| Area | Result | Evidence | Gap |
|---|---|---|---|
| Physics P01-P07 | Met in simulation | 24 headless tests: acceleration, friction, slopes, full loop pass/fail, jump, dive, swim, 30/60/120 Hz parity, fuzz | Feel never played; collider is a single point |
| Rules G01-G04, B02 | Met | systems, game, phases tests incl. exactly five boss hits | Fairness of enemies and boss untested by a human |
| Level L01 | Met by terrain-only bots | all three routes finish; validator rejects 11 broken-level cases | Bots ignore enemies; no human route test |
| Level length L02 | Not met | bots finish in 29-45 s | Target was 2-3 minutes |
| Flow U01, saves S01-S02 | Met in logic | flow tests, corrupt-save fuzz | Real browser storage untested |
| Input U02 | Partly | keyboard remap, touch geometry/multi-touch, gamepad mapping unit-tested | No real touch device, gamepad or iOS/Android test |
| Pause/blur U03 | Logic only | pause freezes timer/physics; audio suspends | Browser autoplay and visibility behaviour unverified |
| Art A01 | Partly | palette, bounds, pivots, tiling checks | Never viewed in game by a person; 22 Pebble frames vs 132 target |
| Audio A02 | Partly | tempo, duration, no clipping, loop seam, one music channel | Never listened to; Safari Ogg support falls back to MP3 (seam not gapless) |
| Tooling T01 | Partly | 140+ tests, build script | No TypeScript, lint, Playwright, Firefox/WebKit runs |
| Performance T03 | Not done | none | No profiling; build is unminified |
| Quality settings | Basic | Auto/Low/Medium/High drop background layers and animation | Not measured on real hardware |
