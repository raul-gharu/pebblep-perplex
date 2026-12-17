# Development log
## S1 Physics core - 17 Dec 2026
Built src/config.js, src/surfaces.js, src/controller.js; tests/run.mjs (24 tests, `npm test`, Node 20).
Result: 24/24 passing in the sandbox. Not browser-tested. Loop pass/fail, swim, jump, dive, 30/60/120 Hz parity and a 60k-step fuzz are covered.
Decisions: traction fades on steep surfaces (otherwise run power carried the player round a loop at low speed); helix loop exit (d=48 px) so the chain crosses itself.
Next: S2 physics lab page (canvas, overlays) for you to play.

## S3 Game systems - 17 Dec 2026
Added src/rules.js, src/save.js, tests/systems.mjs (22 tests). Full suite: `npm test` = 24 physics + 5 lab + 22 systems.
Mutation spot-check: breaking duplicate-pebble protection, invulnerability or boss hit count each makes tests fail.
Not browser-tested; not wired into the lab page yet.

## S4 Level - 17 Dec 2026
Added data/frostfall.level.json (generated), src/level.js (loader + validator), src/entities.js, src/gameWorld.js, src/game.js + play.html (playable test build with placeholder shapes), tests/level.mjs (validator + terrain-only route bots), tests/game.mjs.
Physics fixes found by the level: no reattach lock after a forced (convex) detach; reattach lock kept for leaving a chain end and for jumps.
Bot (terrain only, holds right, ignores enemies): main 29 s, upper 40 s, lower 45 s. Level length 16,500 px. Likely shorter than the 2-3 minute target for a human; tune after playtests.
Not done: moving machinery, hazard/enemy tuning by playtest, art, audio, boss, menus.

## S5 Chase, boss and flow - 17 Dec 2026
Added src/boss.js, src/flow.js, updated gameWorld/entities/level, rebuilt play.html + game.js (DOM menus), tests: boss (10), phases (9), flow (13), smoke (headless fake-DOM run of game.js through title, intro, play, pause, chase, boss, results, retry).
Level now extends to x=19360 with arena walls (inactive until the boss starts), two ledges and four crushers.
Verified: logic and a fake-DOM smoke test. NOT verified: real browser rendering, fairness/feel of chase and boss, mobile.
Known gaps: no audio, no real art, no touch/gamepad, no key remapping, no volume settings, boss victory animation is a placeholder fade to the results screen.

## S6 Pixel art - 17 Dec 2026
Added tools/gen_assets.py (generator), tools/check_assets.py, assets/ (82 sprites, 8 backgrounds, logo), src/art.js, src/anim.js, ASSET_LICENSES.md, docs/asset-pipeline.md, tests/anim.mjs. Game renderer now draws sprites, tiled terrain, parallax, bitmap-font HUD, scarf and intro scenes instead of shapes; integer pixel scale.
Checks: 6 new anim/art tests; asset checks (palette, bounds, pivots, distinct frames, tileable backgrounds) pass. Checks caught identical idle/swim frames and a wrong rotation that cut the slide pose; both fixed.
Not verified: how it looks in a real browser. Frame counts are well below the 132 target. No audio, touch controls or key remapping yet; those move to S7 with release work.

## S7 Audio, input, release - 17 Dec 2026
Added tools/gen_audio.py + check_audio.py (6 tracks, 17 SFX, ogg + mp3), src/audio.js, src/audioDirector.js, src/touch.js, src/gamepad.js, key remapping, volume and touch settings, Auto/Low/Medium/High quality, tools/build.mjs, README and docs. Removed a stale unused src/run.js.
Verified: audio manager rules with a fake context; input unit tests; smoke run now covers audio unlock, music switching, boss music not restarting, remap, touch and portrait layout. Audio checks pass (tempo, duration, no clipping, loop seam, size 2.5 MB ogg).
Not verified: anything in a real browser, on a phone, with a gamepad, or by ear. See docs/testing.md.
