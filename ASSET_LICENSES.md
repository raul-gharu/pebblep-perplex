# Asset licences and provenance
Updated 17 Dec 2026 (stage S6). No assets were copied, traced, recoloured or imported from any game, film or asset pack.

| Asset family | Files | Author / tool | Source and date | Licence / terms | Changes | Uncertainty |
|---|---|---|---|---|---|---|
| Sprites (Pebble, enemies, Captain Blubber and hovercraft, gems, hearts, flags, hazards, terrain tiles) | assets/sprites.png, assets/sprites.json | Perplexity AI assistant working for the project owner; code in tools/gen_assets.py (Pillow shape drawing, no image-generation model, no prompts) | Written and generated 17 Dec 2026 | Created for the project owner; no third-party terms apply | None | Ownership of AI-assisted work is not guaranteed; no legal clearance is claimed |
| Parallax backgrounds | assets/bg_*.png | Same generator (seeded sine-sum ridge silhouettes) | 17 Dec 2026 | As above | None | As above |
| Title logo | assets/logo.png | Same generator, using the project's own 5x7 bitmap font | 17 Dec 2026 | As above | None | Title conflict: a similarly named animated film exists. No trademark search has been run. Obtain advice before sharing beyond a private link |
| Bitmap font | glyph data in assets/sprites.json (from tools/gen_assets.py) | Original 5x7 glyph shapes drawn for this project | 17 Dec 2026 | As above | None | Plain block letters; no named font was copied |
| Menu text (DOM) | play.html | Uses the visitor's system fonts; no font files are bundled | n/a | System font terms | None | None |
| Code | src/, tests/, tools/ | Perplexity AI assistant for the project owner | Dec 2026 | Project owner's choice | None | No dependencies are bundled (no npm packages) |
| Dialogue text | src/flow.js | Two lines are the project owner's example lines from GAME_DESIGN.md; the rest were written for this project | Dec 2026 | Project owner | None | None |

Palette: the provisional palette from GAME_DESIGN.md plus a few added shades (listed in tools/gen_assets.py, 32 colours in total). tools/check_assets.py verifies every sprite pixel uses only these colours.
Audio: none exists yet. Music and sound effects will be recorded here when they are made.
Review: shapes were checked by reading text renderings and numeric checks, not by a person looking at the art in the game. The art owner should review the contact sheet for accidental resemblance to existing characters before wider sharing.

## Audio (added in S7)
| Asset family | Files | Author / tool | Source and date | Licence | Uncertainty |
|---|---|---|---|---|---|
| Music and sound effects | assets/audio/* | Perplexity AI assistant; numpy synthesis in tools/gen_audio.py, scores written for this project | 17 Dec 2026 | Created for the project owner; no samples or third-party material | Not listened to by a person; no similarity review against existing music has been done; ownership of AI-assisted work is not guaranteed |
