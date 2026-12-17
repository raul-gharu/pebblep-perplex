# Physics core (S1)

Units: world pixels, seconds, y points DOWN. Fixed step 60 Hz, 4 internal substeps. Constants: src/config.js.

Surfaces: polyline chains. Tangent t=(dx,dy)/len, normal n=(ty,-tx) (floor normal = up). Curvature k>0 when the centre of curvature is on the normal side (loop interior).

Grounded motion integrates signed speed v along arc length. Gravity along track = g*t.y. Contact needs N = v^2*k - g*n.y >= -0.10*g; otherwise the player detaches with velocity v*t (tracks push, never pull).
Loop top needs v >= about sqrt(0.9*g/k). The helix loop is tighter than a circle at the top (k ~ 0.020 vs 1/64), so the measured threshold is higher than sqrt(g*r).

Traction: input acceleration and braking are scaled by clamp(-n.y,0,1), so walls and ceilings (loop tops) rely on momentum only.
Run input adds energy up to 360 px/s on floors; overspeed above 360 is kept while input is held and never clamped (hard cap 900).

Air: world gravity, swept one-sided collision (earliest hit). Landing attaches only if the contact would hold (N test), else the player bumps/slides along it (ceilings, steep walls).
Swim: water rectangles with 6 px hysteresis, 300 px/s cap, no oxygen, entry keeps 70% speed.

## Known limits (not yet built or tested)
- Collider is a single contact point (feet); no body width, ceilings for slide clearance, moving platforms or one-way platforms.
- Walls are only handled as steep one-sided surfaces; no side-contact hurt logic yet.
- Swimmers bump on surfaces but cannot walk the pool floor.
- slideMax and gamepad/touch are not in S1.
- Nothing has been played in a browser; tests are headless Node only.
