# Audio
tools/gen_audio.py renders all music and sound effects with numpy (no samples, no external audio). The scores are Python data in that file and can be edited; re-run it to rebuild. assets/audio/manifest.json is the track registry used by the game; replacing a file of the same name needs no code change.
Tracks: title (120 BPM, 32 s loop), frostfall (152 BPM, 63 s loop), boss (162 BPM, 47 s loop, shared by the chase and the arena), intro (100 BPM, one pass), victory and gameover stings. 17 sound effects.
Rules in code: one music channel with a short crossfade, the same track is never restarted, 10 effect voices with per-effect cooldowns, independent master/music/effects volume and mute, context suspended on pause or focus loss.
Limits: synthesised, not performed; loop seams are checked numerically only; the slide scrape is a short looped noise burst.
