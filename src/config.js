// All units: world pixels (y points DOWN), seconds. Values are provisional tuning seeds.
export const PHYS = {
  dt: 1 / 60,            // fixed simulation step (s)
  substeps: 4,           // internal substeps per step (accuracy on curves)
  maxCatchUpSteps: 5,    // max fixed steps per rendered frame
  gravity: 1100,         // px/s^2
  runMax: 360,           // px/s, input-driven flat run cap (earned overspeed is NOT clamped to this)
  slideMax: 560,         // px/s, reserved: no effect in S1 (slides get no input acceleration)
  diveCap: 600,          // px/s, resultant cap applied to the dive impulse
  safetyCap: 900,        // px/s, hard cap on any speed
  groundAccel: 480,
  groundBrake: 850,      // braking when input opposes motion
  airAccel: 260,
  jumpImpulse: 390,      // px/s along the surface normal
  jumpCut: 0.45,         // upward velocity multiplier on early release
  jumpBuffer: 0.12,      // s
  coyote: 0.10,          // s
  minSlideSpeed: 40,     // px/s, slide needs movement (no stationary slide)
  rolling: { snow: 170, ice: 55, rock: 320, ideal: 0 },   // px/s^2 when no input
  sliding: { snow: 95, ice: 20, rock: 260, ideal: 0 },    // px/s^2 while sliding
  slideGravityScale: { snow: 1, ice: 1.2, rock: 1, ideal: 1 },
  diveImpulse: { x: 160, y: 300 },
  adhesionTol: 0.10,     // fraction of g of "pull" tolerated before the track lets go (game feel)
  reattachLock: 0.10,    // s, ignore the segments just left
  swimSpeed: 300, swimAccel: 600, swimDrag: 3.0, swimSink: 30,
  waterEntryKeep: 0.7, waterHysteresis: 6, swimJumpBand: 14,
};
