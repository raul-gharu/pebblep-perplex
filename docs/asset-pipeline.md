# Asset pipeline (S6)
Source of truth: tools/gen_assets.py. Run `npm run build:assets` (needs Python 3 and Pillow) to rebuild assets/. Run `npm run check:assets` to verify bounds, palette, pivots, animation frames and background tiling.
Atlas: assets/sprites.png + sprites.json. Each frame: [x, y, w, h, pivotX, pivotY]. Pebble frames are 48x48 with the pivot at the feet (24,46). Enemies pivot at the feet (fish and boss at the centre).
Rendering rules (src/art.js, src/game.js): nearest-neighbour only, integer scale (2-4 chosen from window height), sprite positions rounded to whole screen pixels, terrain drawn as tiled strips along the collision surface so art and collision cannot drift apart.
Animation (src/anim.js) is chosen from gameplay state and never changes physics. Run frames advance by distance travelled. The scarf is a cosmetic tail that is not part of the collider.
Replacing art: keep frame names and pivots, then update the atlas JSON. No gameplay code needs to change.
Frame counts are lower than the design target of 132: 22 for Pebble (idle 4, run 6, jump 1, fall 1, slide 2, dive 1, swim 4, hurt 1, victory 2), 5 frostbot, 4 snowhopper, 5 aqua bot, 10 boss.
