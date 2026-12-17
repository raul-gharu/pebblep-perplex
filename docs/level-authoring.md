# Level authoring
Source of truth: tools/buildLevel.mjs (a small DSL) writes data/frostfall.level.json. Run `npm run build:level`, then `npm test` (validator + route bots).
Schema (schema 1): bounds, spawn {chain,s}, chains[{id,route,material,pts,collapse?,pocket?}], water[{id,x,y,w,h,exit}], gems, health, checkpoints[{id,x,y0,y1,spawn}], enemies, hazards, routes[{id,label,chains,hints}], merges, triggers{finish,bossEntry}, timeOfDay, parallax.
Conventions: y points down; chains run left to right; normals point up (playable side). One-way: you can jump up through a platform from below.
Route links the validator accepts: jump (gap <= 260 px and rise <= 60 px), branch (new chain starts inside another's x-range, <= 62 px above), drop, swim (water volume spans the gap).
Adding a level: copy the builder, give unique ids, add to routes/merges, run validate + bot tests, add the content version to saves.
Limits: moving machinery is not built yet (S5 harbour approach). Art anchors are not separate from collision yet (S6).
