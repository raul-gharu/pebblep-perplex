# Game systems (S3)
Pure logic in src/rules.js (Run) and src/save.js (validation, SaveManager). No rendering or Phaser/DOM access.

Rules implemented: Standard 3 hearts / 5 lives / full reset on death; Easy 5 hearts / unlimited lives / checkpoint (or phase-entry) rollback.
2 s invulnerability, one heart per pickup (not consumed at full hearts), 100 pts per pebble, 200 per enemy, 1000 boss; extra life each 100 pebbles in the current attempt (Standard only).
Boss: exactly 5 valid hits, one per vulnerability window id.

Save: keys pebble.v1.run / settings / introSeen. Loaded data is validated: types, ranges, known level IDs, score = pebbles*100 + enemies*200, pebbles = collected IDs, awarded lives = floor(pebbles/100). Anything failing is rejected and cleared.
Continue restores hearts as saved (no heal), gives 1 s entry protection only. Run is cleared on victory and game over.

Defaults chosen (change in rules.js): pickups left in place when hearts are full; Easy phase entry (chase/boss) creates a respawn anchor; Standard death in chase/boss resets the whole level.
Not yet wired: the game loop calls these (S4/S5); safe-anchor selection (no mid-loop restore) is the level code's job.
