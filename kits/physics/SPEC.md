# Kit spec: physics

## 1. Why this kit exists

Today the AI can only fake motion: `math.plot` moves a point along a formula
the AI has to know in closed form (the projectile example). That covers a
thrown ball in a vacuum and nothing else. With air resistance, friction that
holds and then lets go, a bounce, a collision, a rope going slack or a
cannonball that never comes down, there's no formula to write. Something has to
work the motion out step by step. Its pictures are new too: bodies, ramps,
springs, ropes, force arrows, trails, a ghost run beside the real one. Neither
`math` nor `diagram` has those, and `sketch` draws whatever the AI places, with
no physics behind it. So this kit adds a real simulation that lessons can
**seek**: time is a lesson value the learner scrubs, plays and steps back
through, and the world shows the same state at the same moment every time.

An earlier version had one component per scenario (pendulum, projectile, ramp,
spring). This one has a single world that every one of those scenes is built
from.

## 2. Topics it unlocks

1. Why do a hammer and a feather fall together on the Moon, but not here?
2. Does a heavier ball fall faster? What does air resistance change?
3. What is terminal velocity, and why does a skydiver stop speeding up?
4. Why does a box stay put on a gentle ramp but slide on a steep one?
5. Which wins a race down a ramp: a rolling ball or a sliding block?
6. How does a pendulum's length change its period? Does its weight matter?
7. Why does a heavier mass bounce more slowly on a spring?
8. When two carts crash, where does the momentum go? What about the energy?
9. Why doesn't the Moon fall down? (Newton's cannonball)
10. How fast must you throw something to put it in orbit?
11. Pushing a block across the floor: why does it stop when you stop pushing?
12. Where does a roller-coaster's energy go? (kinetic, stored, lost to friction)

## 3. The memorable moment

**Newton's cannonball.** The learner drags the launch arrow of a cannonball
fired sideways off a mountain on a small planet. While they drag, a dashed path
shows where it will go: a short arc into the ground, then longer arcs that land
further round the planet, then the path closes into a circle. It never comes
down. They let go and press play, and the paths of their earlier throws stay
on screen as faint lines. That's the whole answer to "why doesn't the Moon fall
down?": it's falling the whole time and keeps missing.

A second beat lands in the falling lesson. The learner toggles the air off.
The feather's run is worked out again on the spot, and its old drifting fall
stays behind as a dashed ghost while it now drops level with the hammer, their
strobe dots matching row for row. Under both runs is what the whole kit is
built on: **time is a slider**. Drag it back and a bouncing ball un-bounces,
exactly the way it fell.

## 4. Components

One component. The time graph is drawn inside it (see "Graph" below for why).

### `physics.world`

- **Draws:** a 2D side view in metres: the ground, straight surfaces (ramps,
  walls, tables), attractors (planets: solid circles with their own pull),
  bodies (ball, block, sheet), springs (zigzag coils), ropes and rods, and
  pushes (applied forces). It can also show force and velocity arrows, trails
  or strobe dots, a ghost run, a small energy bar, a scale bar ("1 m"), a clock
  ("0.64 s"), and a graph strip under the scene of what it measures over time.

- **State, sketched** (defaults in brackets; any number can be live):

  ```
  time        s [0]. Make it live with a played value: {"=": "t"}
  until       s [10], 1–60. How long a run is worked out for measurements
              (landing, period); set it to the time value's max
  gravity     m/s² [9.8; off when attractors are given]
  air         air density as a multiple of sea-level air [0 = vacuum], 0–10
  ground      {y [0], friction [0.3], bounce [0.3]} | false  [on]
  view        {x: [min,max], y: [min,max]} [fitted to the setup and the run]
  bodies[≤8]  {id, shape: ball|block|sheet [ball], mass kg [1], size m across [0.3],
               x, y | on: surfaceId + at: m along it, vx, vy [0], bounce [ball 0.6,
               block 0.1, sheet 0], label, tone [first accent, rest ink],
               arrows: [velocity, weight, normal, friction, drag, spring,
               tension, gravity, push, net, momentum] [none],
               trail: none|line|dots [none], drag: none|place|launch [none]}
  surfaces[≤6] {id, from: [x,y], to: [x,y] | angle° + length, friction [0.3],
               sliding (moving friction, if lower) [= friction], label, tone,
               drag: none|angle [none]}
  springs[≤4] {id, from, to (body id or [x,y]), k N/m [20], rest m [the gap at
               the start], damping N·s/m [0]}
  ropes[≤4]   {id, from, to, length [the gap at the start], rod [false]}
  attractors[≤2] {id, x, y, radius m, pull: surface gravity m/s² [9.8], label}
  pushes[≤4]  {on: body, x, y N | size N + angle°, from s [0], until s [forever]}
  ghost       {label, ...any of: gravity, air, bodies.<id>.{mass,size,x,y,vx,vy},
               surfaces.<id>.{friction,angle}}: a second run, drawn as a dashed
               ghost, for "same, but…"
  graph       {plot: [{of: "ball.y" | "energy.lost" …, label, tone}] ≤3,
               against: "time" | "<body>.<measure>" [time],
               marks: [{at: s, label}] ≤2}: upright dashed lines at moments,
               e.g. the learner's guess of when it lands (v1.2)
  ```

  Three fields make a good scene: `time`, one body and `air`. The rest have
  defaults. Validation catches overlapping starts ("ball starts inside 'ramp';
  raise it 0.12 m, or use on: 'ramp'"), unknown ids (naming the valid ones),
  springs too stiff for the step ("k/mass over 10 000 can't be stepped
  smoothly; lower k or raise mass"), and gravity given together with
  attractors.

- **Display:** `labels` [true], `clock` [true], `scale` [true],
  `energy` [false] (a stacked bar: kinetic, stored, lost), `path`:
  `trail|ahead` [trail] (`ahead` dashes the rest of the run too; leave it
  off in predict steps), `keep` 0–3 [0] (faint paths of the learner's last few
  runs in this step, each labelled with what was different, e.g. "6 m/s").

- **Time and lesson values: how it stays seekable and fast.**
  - A run is a pure function of the physics fields (everything except `time`
    and `display`). It is always worked out from t = 0 in fixed 1/240 s steps,
    in the order the bodies are listed, and every step is cached (positions,
    angles, velocities). The scene at time t is read from that cache and
    interpolated between the two steps around it. So the same t always shows
    the same state, whether the learner got there by playing, scrubbing back, a
    `set` or an undo. The world never steps forward from what's on screen.
  - When `time` changes (play, scrub, `set` gliding), the world only looks up
    the cache. Nothing is simulated.
  - When a physics field changes (a live `mass` gliding, `air` toggled), the
    world starts a new run. First it works out the run up to the current t, at
    once, so the frame is right. The rest of the run up to `until` is worked
    out in idle chunks of ≤ 6 ms per frame, and the whole-run measurements are
    published when it finishes. Runs are kept in a small cache keyed by a hash
    of the physics fields (the last 8), so undo, sliding back to an earlier
    value, the ghost and `keep` paths cost nothing.
  - Budget, measured with planck in this repo's Node: a 6-body mixed scene
    takes about **3.3 ms per simulated second** once warm, and about 9 ms on
    the first run. Re-working a run up to t = 3 s takes about 10 ms. That's fine
    during a 520 ms glide; at t = 10 s it drops a glide to about 30 fps, which
    is acceptable. The step size never changes during a drag, because a
    coarser step would give a different run and the picture would snap when
    the drag settled. A unit test benchmarks every example's full run (budget:
    50 ms on CI).
  - When the AI patches a constant (not live) physics field, the run jumps.
    Bodies then glide from their old pose to their new pose at t (BEAT.stroke,
    eased), and trails redraw from the new run behind them. Bodies, surfaces
    and springs that are added draw in or land after the moving things settle;
    removed ones fade out.
  - If t passes `until`, the run is extended lazily (cap 120 s). If t < 0, the
    world shows the start.

- **Live:** `time` (looked up each frame); `gravity`, `air`; `bodies.*.mass,
  size, x, y, vx, vy, bounce`; `surfaces.*.angle, length, friction`;
  `springs.*.k, rest, damping`; `ropes.*.length`; `attractors.*.pull`;
  `pushes.*.size, angle`. Each physics change re-runs as above; because lesson
  values glide, the scene morphs smoothly rather than swapping.

- **Learner can** (only where enabled, and the handles look draggable: filled
  handle, ring, grab cursor):
  - `drag: place`: move a body's start. On a surface it slides along the
    surface; on a rope it moves round the circle (that sets the release angle);
    on a spring it moves along the spring's line.
  - `drag: launch`: drag the tip of the start-velocity arrow, like a
    slingshot. It sets vx and vy, snapping to 0.1 m/s and 1°.
  - `surfaces drag: angle`: drag the high end of a ramp to tilt it about its
    low end, snapping to 1°. A body sitting `on` the ramp tilts with it.
  - All three edit the start, so a grab when t > 0 first glides `time` back to
    0 through `ctx.change({time: 0})` (time must be a bare value for this).
    While dragging, the new run's path ahead is dashed whatever `path` says;
    that is the memorable moment. On release it reports a summary: "Launched
    the cannonball at 7.2 m/s, level", or "Tilted the ramp to 28°; the block
    starts to slide". Fields that are bare live values write back to their
    value; others patch the state.
  - Keyboard: each handle is focusable; arrow keys nudge (Shift for ×10), and
    Home returns it to where it started.

- **Publishes:**
  - At the current time: `time`; `bodies.*.x, y, vx, vy, speed, ke, px, py`;
    `energy.kinetic, energy.stored, energy.lost, energy.total`;
    `momentum.x, momentum.y` (all bodies).
  - From the whole run, published as soon as the run is known (so an estimate's
    answer exists before its reveal): `bodies.*.lands` (first landing, s),
    `landX`, `landSpeed`, `peak` (highest y), `bottomSpeed` (speed at its
    lowest point), `stops` (comes to rest, s) and `stopX`, `period` (one
    full swing, bounce or orbit), `around` (degrees round its attractor at
    landing or at the end), `vxEnd, vyEnd` (velocity at the end of the run, so
    after any crash). The same for the ghost under `ghost.bodies.*.…`. Any of
    these that doesn't happen within the run is published as `null`.
  - `lands`, `landX`, `period`, `peak`, `bottomSpeed` and `vxEnd` are marked
    `predictable`.
  - Lessons bind these to values for readouts and goals, e.g.
    `bind world.bodies.ball.lands → land`.

- **Inputs** (for bindings): the live fields above, addressed by id, e.g.
  `bodies.ball.mass`, `surfaces.ramp.angle`.

- **Graph strip:** with `graph` set, the scene takes the top ~62% and a time
  graph sits underneath, sharing the clock. It's styled like `math.plot` (same
  axes, 11px numbers, labels placed by score). Each series is drawn up to t,
  with a cursor at t. The rest of the run is dashed only when `path: ahead`,
  and the ghost's series is dashed and muted. Its y range comes from the whole
  run and stays fixed, so a curve never rescales as it draws. Measures:
  `x y vx vy speed ke pe px` per body, and `energy.*`, `momentum.x` for the
  world.
  *Why it's inside the world:* `math.plot` only takes static `data` points or
  formulas, and its `trace` remembers the path the values took, so scrubbing
  back leaves the trail wrong. Components can't pass a whole series to each
  other (bindings carry single numbers), so a separate `physics.graph` would
  have to work the run out again. See "Open" below.

- **Visual language:** flat, theme tokens only, on `--exa-stock`.
  - **Ground and surfaces:** the ground is an ink line at `--exa-stroke-2`
    with a muted band under it. A surface with friction gets a fine muted
    hatch on its underside; a frictionless one is a clean line, so "ice" is
    visible at a glance.
  - **Bodies:** drawn at true size: a ball is a circle with one spoke line
    (so rolling shows), a block a rounded square, a sheet a thin rounded bar.
    They're filled with their tone and have a 1px stock outline.
  - **Springs, ropes, rods:** a spring is a zigzag with a fixed number of
    coils, so their spacing shows the stretch. A rope is a stroke-1 line and
    sags as a soft curve when slack; a rod is stroke-2. Pivots are small
    muted mounts.
  - **Arrows:** velocity is accent; forces are ink at stroke-2, labelled
    W, N, f, drag, F, T. Every force arrow shares one N-per-pixel scale (and
    velocities one m/s-per-pixel), fixed from the run's largest, so lengths
    compare honestly and don't rescale as things move. An arrow under 6px
    hides, along with its label.
  - **Trails:** `line` is a thin path that fades with age; `dots` are strobe
    dots every 0.1 s, so spacing shows speed. Both are drawn from the cache
    between t−3 s and t, so they rewind correctly.
  - **Ghosts and kept paths:** dashed muted outlines and paths. Dashed always
    means "a run that isn't this one".
  - **Energy bar:** kinetic (accent), stored (ink), lost (muted), with the
    starting total as a dashed line.
  - **Off-screen bodies:** a body that leaves the view gets a small edge marker
    pointing to it.

- **Honesty (the model statement):**
  - *Models:* rigid bodies in 2D moved by uniform gravity or the pull of fixed
    attractors (inverse-square), quadratic air drag, ideal springs, and ropes
    and rods. They meet straight surfaces with Coulomb friction (one
    coefficient for starting and one for sliding), and collide with a set
    bounciness. Balls roll and blocks can tip. The run is worked out from the
    start in 1/240 s steps (Box2D, via planck.js).
  - *Assumes:*
    - Still air; drag ½ρC_dAv² with a fixed C_d per shape (ball 0.47, block
      1.05, sheet 1.28, falling flat).
    - Springs and ropes have no mass; ropes don't stretch.
    - Collisions are instant.
    - Attractors are fixed in place and bodies don't pull on each other.
    - Planets are small and scaled: a 6 m planet with Earth's surface pull
      needs ~7.7 m/s to orbit, where Earth needs 7.9 km/s.
  - *Accuracy:* times are good to about one step (±0.005 s). Periods are
    within ~0.1%. Energy drifts under 1% over 10 s, which shows up in "lost".
    Momentum in body–body collisions is conserved to rounding. Readouts
    should show 2 decimals for seconds and 2–3 significant figures elsewhere.
  - *Can't show:* fluttering or tumbling in air (a sheet falls flat), lift,
    wind, buoyancy, spin curving a ball, bodies bending or breaking, ropes and
    springs with weight or waves, heat flow, two-body or many-body orbits,
    relativity. Real objects' drag is only roughly a ball's or a sheet's.

### Teaching tips (manifest)

- "Anything that moves on its own is a `physics.world` with `time: {"=": "t"}`;
  define t with min 0, max equal to `until`, and `play: {}` so it runs in real
  seconds."
- "To compare, change one thing: give a `ghost` the same scene with one value
  different, or let the learner drag and turn on `keep`."
- "Bind whole-run measurements (`bodies.ball.lands`, `period`) to values for
  readouts and estimates; they're known before the run plays. In an estimate
  of a time, mark the guess on the graph (`graph.marks`) and ask about a
  clean number (from 4.9 m it takes 1 s; how long from 19.6 m?)."

## 5. Example lessons (the acceptance tests)

Written as JSON in phase 2; outlined here.

1. **`falling.json`: "Do heavy things fall faster?"** A hammer (block, 1 kg)
   and a feather (sheet, 0.005 kg) side by side with `trail: dots` and a
   height-time graph.
   - **Predict** which lands first. The wrong pick "the hammer, because it's
     heavier" `shows` a ghost of a 1 kg feather landing with the hammer.
     Weight isn't the reason.
   - **Play** with air on.
   - **Toggle** `air` to 0: the feather re-runs and glides to its new pose,
     the old fall stays as a ghost, and the strobe dots line up.
   - **Estimate** the landing time from 19.6 m in a vacuum, given that 4.9 m
     takes 1 s (`answer: hl`, bound from `bodies.hammer.lands`). The guess is
     a dashed mark on the time graph; the run lands at 2 s beside it.
2. **`ramp.json`: "When does a box start to slide?"** A block `on` a ramp
   with `drag: angle` and weight, normal and friction arrows.
   - **Goal:** tilt it until it just slides. The friction arrow grows until it
     can't match the pull down the slope.
   - **Step change:** `sliding` friction drops below `friction`, and the ramp
     angle is `set` so the ramp glides to a new angle.
   - **Estimate** `bottomSpeed`.
   - **Race:** add a ball beside the block; the ball lands in after the block
     has moved. The rolling ball loses to the frictionless block.
3. **`orbit.json`: "Why doesn't the Moon fall down?"** A mountain on a small
   planet (attractor), a cannonball with `drag: launch` and `keep: 3`.
   - **Predict** what a faster throw does. Wrong answers show their path.
   - **Goal:** throw it so it never lands (`when: around > 350`). This is
     the memorable moment.
   - **Graph** `ball.speed` over time: constant on a circle, rising and
     falling on an ellipse.
   - **Estimate** the period.

Between them they cover every field group: bodies, surfaces, attractors,
ghost, graph, keep, energy (lesson 2's last step), and drag, launch and tilt.
Springs, ropes and pushes get their own gallery examples and unit-tested
scenes (pendulum, mass on a spring, carts crashing, a pushed block). A fourth
lesson on pendulums and collisions is a candidate if review wants every topic
replayed.

## 6. Edge cases

**Accuracy and determinism** (unit tests on the pure sim):
- **Closed forms:** free-fall landing within 0.5% of √(2h/g); a frictionless
  ramp's acceleration within 1% of g·sinθ; a rolling ball's within 1% of
  (5/7)g·sinθ.
- **Pendulum:** period within 0.2% of the exact large-angle value (AGM) at
  10°, 45° and 120°, and amplitude loss under 1% over 10 s. (Probed:
  planck at 240 Hz gave −0.06% and −0.7%.)
- **Spring:** period within 0.5% of 2π√(m/k).
- **Collisions:** an elastic and a sticky cart crash conserve momentum to
  1e-9; the elastic one keeps KE within 0.5%.
- **Orbit:** a circular orbit keeps its radius within 1% over 5 laps.
- **Seeking:** seek(t) is identical after play, scrub back, a `set` and undo,
  and a run is bit-identical when worked out twice.

**Extremes:**
- mass 0.01 and 1000 in contact (Box2D jitters at big mass ratios: test a
  stack);
- air 0 and 10; gravity 0 (a body drifts in a straight line);
- friction 0 and 2; bounce 1 (bouncing forever; drift goes into "lost");
- ramp angles 0° and 90°;
- a block exactly at tanθ = μ: it stays put, and one degree more makes it
  slide;
- a stiff spring at the validation limit.

**Degenerate setups:**
- a rope at length 0 (validation);
- a pendulum released at 180°, or one whose rope goes slack;
- a body starting inside a surface or another body (validation names both);
- a spring with both ends on the same body.

**Never happens:**
- the body never lands, never stops or never repeats: the property is `null`.
  Note that a bound value then keeps its old number (see Open).

**Fast and far:**
- a ball at 50 m/s into thin ground doesn't tunnel through (bullet/CCD on);
- a body escapes the view (edge marker);
- an orbit escapes (`around` and `period` are null).

**Lots on screen:**
- 8 bodies, each with arrows and dot trails: tiny arrows hide, labels never
  overlap, and the 8-body full run stays within the 50 ms budget.

**Time:**
- t beyond `until` (extended lazily); t < 0;
- a physics value gliding while t = 10 s (the frame-time test);
- the time value isn't live, so the world stays frozen at `time`.

**Sizes:**
- 420×720 and 880×620, light and dark;
- below ~300px height the graph strip hides before the scene shrinks;
- labels up to 24 characters;
- a tiny body in a huge view is drawn at no less than 3px radius, and that
  minimum is the only place drawing isn't to scale.

## 7. Not in scope

- 3D, fluids and buoyancy, soft bodies, cloth, rope or spring waves;
- pulleys and gears;
- charges, magnets and circuits;
- heat;
- two-body or n-body orbits;
- rockets losing mass;
- the learner drawing their own surfaces;
- a component per scenario;
- realism beyond the model statement (no textures, no shadows);
- sound.

## 8. Library

**planck.js** (MIT, v1.4, 297 KB minified, 55 KB gzipped, pure JS,
float64, synchronous). It's a maintained port of Box2D, the most proven 2D
rigid-body engine there is. It handles the hard parts we must not hand-roll:
contacts, rolling, tipping, stacking, restitution, joints and fast-body CCD.
We wrap it:
- **Settings:** fixed 1/240 s steps with 8 velocity and 3 position iterations.
  Sleep is off (it freezes slow pendulums), and the restitution threshold is
  lowered so small bounces stay honest.
- **Exact friction and bounce:** set per contact in `preSolve`, with a
  starting coefficient below a slip speed of 0.01 m/s and a sliding one above
  it.
- **Forces we add ourselves:** drag, Hooke springs, attractor pull and pushes,
  each step. (Box2D's damping and soft joints aren't the physical laws, so we
  don't use them for this.)
- **Our own layer:** the step cache and event finding (landing, turnarounds,
  periods, crossing times interpolated within a step).

Measured here (a 6-body mixed scene, 10 s, warm, in this machine's Node):

| | planck | rapier2d-compat | custom Verlet probe |
|---|---|---|---|
| 10 s run at 240 Hz | ~33 ms | ~18 ms | ~21 ms (at 1200 Hz) |
| Pendulum period error | −0.06% | −0.01% | −0.03% |
| Amplitude loss over 10 s | 0.7% | 0.2% | 0.8% |
| Size, gzipped | 55 KB | 1.29 MB | — |
| Precision | float64 | float32 | — |
| Startup | sync | wasm, async | — |
| License | MIT | Apache-2.0 | — |

- **Not rapier2d:** it's twice as fast, has better joints and is deterministic
  across machines. But it's 23× larger, float32 and async-loaded. Cross-machine
  determinism isn't needed here: a run is always worked out on the learner's
  machine and only compared with itself. It's the fallback if planck misses
  the 50 ms budget.
- **Not matter-js** (MIT, 26 KB): position-based, with air drag and friction
  as per-step damping rather than physical coefficients, and known jitter.
  That breaks the honesty bar for μ, drag and energy.
- **Not a custom integrator:** it's no faster in practice (probe above). It
  would mean hand-rolling contacts, rolling and tipping, and it would stop
  being general the moment someone builds a seesaw.

## Open

1. **Graph inside the world vs a separate `physics.graph`.** A separate
   component would need either a shared "series" channel (a component
   publishes an array that `math.plot` can draw as a line) or a kit-internal
   registry of runs keyed by component id. That one breaks when the graph is
   drawn alone (gallery, play-test). The spec puts the graph inside the world;
   the shared channel is a request for later.
2. **A world with no live `time`** stays frozen. Should it show its own small
   play button instead? It would duplicate the lesson's control, so the spec
   says no.

## Build notes (v1, as built)

The review put quality before breadth. What shipped, and what was cut:

- **Built:** the world (planck.js, fixed 1/240 s steps, cached seekable runs),
  balls, blocks and sheets, gravity, air, ground, trails and strobe dots, the
  view; attractors, launch drag, `keep` and the dashed path ahead; surfaces
  with starting and sliding friction, tilt drag, force and velocity arrows and
  the graph strip; the ghost run.
- **Cut, and left out of the schema entirely:** springs, ropes and rods,
  pushes; the energy bar; graph `against` (graphs are always against time);
  arrows `spring`, `tension`, `gravity`, `push`, `momentum`; ground `bounce`
  (a contact's bounce is the bodies' own). Lessons 7 and 11 in §2 wait for them.
- **Changed from the spec:** whole-run numbers that can be missing publish a
  0/1 flag beside them (`landed`, `stopped`, `orbits`, `moved`), because nulls
  stick in bound values. A body that hits a planet stays where it lands.
  A world with no live time shows its start (open question 2: no own play
  button).
- **Drawn size (v1.1):** a body is drawn to scale unless that would make it
  smaller than 14 px across (a sheet 24 px wide, 5 px thick). Then it's drawn
  at that size, keeping its shape, and lifted to sit on whatever it rests on
  (ground, surface or planet), so it never sinks in. Its path, times and
  collisions use its true size; the model statement says so. This replaces the
  3 px minimum in §6.
- **Graph beside the scene (v1.1):** the graph strip goes beside the scene
  instead of under it when that draws the scene at least 25% bigger (a tall
  drop in a wide panel). The choice depends only on the panel and the setup's
  shape, so it doesn't flip while a run plays. Beside the scene, a graph of
  heights (`.height` or `.y`) shares the scene's vertical scale: its baseline
  is the ground line and each curve runs level with its body.
- **Frame budget (v1.1):** working out runs gets 2 ms of script per frame,
  shared between a setup change and the frame's idle work (it used to spend
  its budget twice in one frame). Whole-run numbers are measured only once a
  run has stayed put, and graph series are sampled once per run. Measured at
  880×620 with a value gliding every frame at t = 10 s (orbit, steps 3 and 4):
  about 2.7–2.9 ms of script per frame on average, 3.6–3.8 ms at the 90th
  percentile.
- **Graph marks (v1.2):** `graph.marks` draws an upright accent dashed line at
  a moment, labelled at its top (the label slides with it, kept inside the
  graph, so it never jumps sides). Bound to an estimate's guess value it gives
  the guess slider something to move on the visual before the answer, and the
  reveal's run lands beside it. From review: an estimate whose slider moved
  nothing on screen felt like it had no feedback.
- **Runs, paths and labels (v1.3):**
  - *Runs follow live values at once.* A new run glides in from the old one
    only when a field a step or the AI wrote changes (a jump). A live value
    already glides on its own and a drag follows the hand, so their runs show
    at once: a box on a ramp sits on the ramp every frame while it tilts.
    While the learner drags, runs get 8 ms a frame (not 2), so the dashed
    path ahead is whole on the next frame.
  - *Paths round a planet stop after one lap*, and their points sit on a
    fixed grid of times, with the dashes of the path ahead offset by the
    path already travelled: an orbit is one closed loop that holds still
    while the ball goes round it, never lap on lap.
  - *Labels of bodies going round a planet* sit straight out from it,
    turning with the body, and go back outside as soon as they're clear.
  - *Hills:* slopes joined end to end whose free ends rest on the ground or
    a planet (a mountain) are filled like the ground and not hatched.
  - *Ghost `path: 'ahead'`* draws the ghost's whole run at once, its body
    where the path ends (one lap round a planet): the picture of a predict
    option before anything plays. The ghost can change `sliding` too.
  - *Graph level marks:* `marks: [{value, label}]` draws a level across the
    graph (a guessed speed); the range widens to show it.
