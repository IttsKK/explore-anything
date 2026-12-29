# Kit spec: camera

This is the second design. The first was clunky and confusing: a cone that
flickered while dragging, a photo that didn't follow the scene.

## 0. What we're not repeating

| First design | Why it failed | Now |
|---|---|---|
| Two big components, each taking the whole camera (aperture, shutter, ISO, focal length, focus, sensor size, subjects, backdrop). | Every lesson opened with everything at once. A beginner saw a ray diagram, a log distance scale, a close-up inset and a meter before learning what an aperture is. | Small **parts**, each drawing one mechanism from one to three numbers. A lesson adds parts as the ideas arrive. |
| Three drag handles in one diagram (blades, focus mark, subjects), plus tap-to-focus in the photo. | Nobody knew what to touch. | At most one handle per part, only where the gesture is the real one (turn the iris open). The lesson's levers do the rest. |
| Cones re-clipped and labels re-placed every frame. | Geometry switched branch mid-drag (clamps, which side a cone lands), so it flickered. | Every shape is one continuous function of state. No clamps that change which shape is drawn. Labels freeze while a drag is under way and glide once it settles. |
| The photo kept its own idea of the scene, cached in layers. | It stopped following some changes. | Each part renders straight from state, every frame. No caches keyed on anything but the theme. |
| Levers in "stops" and "EV". | Jargon before meaning. | Beginner levers are named choices (`f/2 … f/16`, `1/1000 … 1/15 s`) or plain words ("small … big"). Stops arrive as a later idea, if at all. |

## 1. Why this kit exists

Cameras are taught with sentences ("a smaller aperture lets in less light")
that only land once you've seen the blades close and the light thin out.
No kit can show that. `sketch` can draw any shape and make it follow a
value, so in principle the AI could draw an iris from seven blade paths with
formulas, but it would be slow to write, easy to get wrong and not honest:
nothing ties the opening to the light let in. The camera kit adds **drawn
mechanisms that look right from one number** (an iris, a shutter, a sensor,
a light path, a photo), **one shared model** behind them (light in ∝ area of
the opening × time × scene light; ISO as gain; shot noise; thin-lens blur),
and **zoom between scales** (camera → sensor → photosites), so the same
picture can go from "where is it?" to "how does it work?". The parts also
fit the eye: an iris is a pupil, a sensor is a retina, a light path is the
eye's lens.

## 2. Topics it unlocks

1. What is the exposure triangle? (beginner)
2. What does the aperture actually do? Why do f-numbers go 1.4, 2, 2.8, 4?
3. Why does a fast shutter freeze motion, and a slow one blur it?
4. What does ISO really change, and why does it make photos grainy?
5. How does a camera sensor turn light into a picture? (deep)
6. Why are night photos noisy even on a good camera? (shot noise)
7. Why do bright skies "blow out" to pure white? (full wells)
8. Why does a wide aperture blur the background?
9. How does your pupil adapt to the dark? (iris as pupil)
10. What is a pixel, physically?
11. Why does a fast shutter make a "slit"? Why do propellers bend in phone videos?
12. How does a camera see colour? (needs §9.4)

## 3. The memorable moment, as a storyboard

**The photo is just how full each bucket got.** The camera zooms in through
the lens mount to the sensor, then to a patch of photosites. The learner
presses play: the shutter opens and light rains into the wells; the sky's
wells fill fast, the hill's slowly. Then the view zooms back out, and the
fill levels, seen from far away, *are* the photo.

The beginner version of the same moment: the learner turns the iris open
and the light pouring into a single bucket speeds up, while the photo beside
it brightens in step.

Storyboard (mockups on the concept page, "The moment"): four of lesson B's
six steps.

1. **Lens off** (step 1). The front of a camera with its lens removed; the
   chip shows the scene's faint tint in the mount. *Touch:* play Zoom.
   *Answer:* the view glides in through the mount to the chip, then to a
   9 × 6 patch of photosites; a dashed box marks the patch all the way in.
2. **Buckets in a grid** (step 2). The step says the cups are drawn from
   the side, like buckets catching rain. *Touch:* a predict: "Which fill
   first?" (sky, hill, all the same). *Answer:* the exposure plays and the
   sky's race ahead.
3. **The real names** (step 3). The words on the visual swap from bucket to
   photosite and full well (`terms` 0 → 1); the step names photons and
   charge. *Touch:* drag the exposure. *Answer:* dots land one by one,
   each nudging its level up.
4. **Zoom out** (step 6). *Touch:* Zoom. *Answer:* the photosites shrink
   into pixels, each taking its level as its brightness, with no seam: every
   pixel counts light exactly as the close-up wells do.

**Everything on screen** (each with its sentence; the page lists them all):
lens mount ("where the lens attaches; the sensor sits behind it"), sensor
("a chip that counts light"), photosite ("one light-sensitive spot: it
collects charge and can only hold so much"; drawn as a bucket first), light
dot ("one photon arriving"), full line ("full-well capacity; any more light
is lost"), pixel ("one photosite's level, seen from far away"), spot ("where
one point's light lands").

**What will confuse a first-timer** (and what the design does):
- *"Is this a real sensor?"* The note says "9 × 6 of about 24 million" and
  the zoom passes through the real chip, so the scale is felt, not stated.
- *"Why do dots fall 'down' into a chip that faces me?"* Wells are drawn as
  cups seen from the side, a standard picture; lesson B's step 2 says so, and
  a kit tip tells the AI to say it once.
- *Zooming loses your place.* The zoom is centred on the same patch, the
  dashed box stays until the photosites themselves arrive (zoom 1.85), and
  every pixel shows the scene's tint (sky or hill) before any light lands,
  so mid-zoom is never one dark square.
- *"Is it really a bucket?"* No: once the basics land, the bucket turns into
  the photosite on screen (`terms`), and the lesson goes on in real terms.
- *Levels vs brightness.* At the photo zoom the level turns into a flat
  brightness across the zoom, not at one moment, so the two read as one.

**Rich or simple:** rich (zoom, played time, several parts in step), so the
concept gets the most care. Each part alone is simple.

**What the AI must turn on:** `zoom` as a lesson value with `play` (about
one level a second, step 0.01), because a 520 ms glide is too fast for a
25× camera move; `time` as a played value with a fine step (0.01); the
`photons` extra on the sensor. Each field's describe says so.

## 4. Components

All parts share value names by convention (the kit's teaching tip):
`f` (f-number), `t` (shutter, s), `iso`, `light` (scene light, 0–1). Two
parts showing one camera use the same formulas, so one lever moves both.
Every part's extras are **off by default**: the bare part is the beginner
form (see §9, decision 3).

### `camera.iris`: the aperture, from the front
- **Draws:** the lens barrel ring and N blades around a polygon opening;
  light glows through the opening. Closing turns the blades like a real iris.
- **State:** `f` (2.8; f/1.4–f/22), `blades` (7; 5–9), `show: []` from
  `["number", "light", "compare"]`: the f-number under it; a field of light
  dots behind (more visible = more light); a dashed ring for `compareF`.
- **Live:** `f` and `compareF`. Blades turn every frame from state.
- **Learner can:** drag the one handle, a dot just outside the opening's edge (so it never hides a small opening), in or out
  (writes `f` when it is a bare value). Arrow keys: one stop.
- **Publishes:** `f`, `area` (relative to f/1.4), `light` (relative to `compareF`).

### `camera.shutter`: the shutter, from the front
- **Draws:** the sensor gate with two curtains of slats. A played `phase`
  (0–1) runs one exposure in slow motion: the first curtain drops, the
  second follows `t` later. At fast speeds only a slit crosses.
- **State:** `t` (1/125 s), `phase` (1 = finished), `show: []` from
  `["timeline", "slit"]`: an open/closed bar under it; the slit's width named.
- **Live:** `t`, `phase`. Curtains are positions of `phase`; nothing tweens.
- **Learner can:** nothing on the visual (play is the lever).
- **Publishes:** `open` (0/1 now), `slit` (fraction of the gate).

### `camera.sensor`: photosites, from one bucket to the camera
- **Draws, by `zoom`:** 0 the camera front, lens off, chip in the mount;
  1 the chip, its picture made of pixels; 2 a patch of wells (`cols × rows`).
  Between, it glides like a camera move (d3 `interpolateZoom`), and wells
  turn into pixels by level of detail.
- **State:** `cols` × `rows` (1 × 1 = one big bucket, the beginner form;
  up to 12 × 8), `exposure` (light collected: f, t, light and ISO combined
  by a formula, or the kit's helper), `time` (0–1 played: how far through
  the exposure), `scene` (`sky` default, `even`, `dark`), `zoom` (2),
  `show: []` from `["photons", "noise", "full", "counts", "colour"]`.
- **Live:** all numbers. Levels come from seeded photon arrival times, so a
  played `time` makes dots land one by one (the count benchmark) and never
  reshuffles. Back in time, levels drop the same way.
- **Learner can:** nothing on the visual; the levers are time and zoom.
- **Publishes:** `fill` (mean, 0–1), `clipped` (share of full wells),
  `noise` (spread of levels), `zoom`.

### `camera.lightpath`: the light, from the side
- **Draws:** a subject on the left, a lens with its aperture gap, the sensor
  on the right; one cone per subject (≤ 2) from subject through the gap to
  where it meets. Where a cone misses the sensor's plane, its blur spot is
  a bracket on the sensor.
- **State:** `f`, `focus` (m), `subjects` (≤ 2: `{id, distance, label}`),
  `show: []` from `["spot", "depth"]`.
- **Live:** `f`, `focus`, distances. The cone is one polygon whose corners
  are continuous in state, so it can't flicker.
- **Learner can:** drag the focus point (writes `focus`). That's all.
- **Publishes:** `spot.<id>` (mm), `sharp.<id>` (0/1).

**Analogy, then the real thing (`terms`, on `camera.bucket` and
`camera.sensor`).** How analogies work here: introduce the
analogy, convert it to the real terms once the basics land, go on in real
terms, and skip it for a learner who knows. `terms` 0 draws the analogy (a
tapered bucket with a handle; words bucket, full), 1 the real thing (a
straight well in the silicon under a microlens, collecting charge; words
photosite, full well, charge). Between, the shape morphs and each word dips
out and back in as it swaps. Default 1, so an AI that leaves it out never
teaches an unconverted analogy. Lessons set it to 1 in the step that names
the real terms, and keep it there.

### `camera.spot`: one point's light on the pixels
- **Draws:** a close-up of the pixel grid; each pixel lit by how much of one
  point's light it catches (the Airy pattern, 2.44 · λ · N to its first dark
  ring, λ = 0.55 µm, integrated over each pixel), with the first dark ring
  dashed and one pixel outlined. The view takes in seven pixels or twice the
  spot. `side` adds the why on the left: flat waves through the opening,
  spreading more the narrower it is (single-slit picture, not to scale).
- **State:** `f` (8), `pixel` (µm; 6 = 24 MP full frame, about 1 for a
  phone), `side` (false).
- **Publishes:** `disc` (µm), `pixels` (spot width in pixels), `soft` (1 once
  the spot is wider than two pixels).

### `camera.photo`: what the camera records
- **Draws:** a simple scene (sky, hill, a person, a cyclist, lights) as the
  camera would record it: brightness from exposure, background blur from
  the aperture, motion smear from the shutter, grain from ISO and light.
- **State:** `f`, `t`, `iso`, `light`; any left out sit at "correct" and
  have no effect (§9, decision 4). `scene` (`street` default, `night`).
- **Live:** all four; rendered from state every frame (CSS filters on a few
  SVG layers; no caches).
- **Learner can:** nothing; it answers the other parts.
- **Publishes:** `exposure` (stops over/under), `frozen` (0/1), `grain`,
  `soft` (diffraction).
- **Diffraction:** the whole picture softens once
  the Airy disc passes about 1.6 pixels (`pixel`, default 6 µm): nothing at
  f/8, a little at f/16, plain in the loupe at f/22. Exaggerated about 6×
  over the true blur at this picture's size so it shows at lesson size; the
  loupe is where it reads. Always on: f/22 is never shown perfectly sharp.
- **Dark mode:** the picture keeps its daylight
  colours in both themes; only the frame, labels and controls follow the
  theme.

**Honesty (model, all parts):** light in ∝ (1/f²) × t × scene light; ISO
multiplies the reading, not the light, so it amplifies noise too; each well
counts photons (Poisson, seeded), with a full-well limit; blur from the
thin-lens circle of confusion plus diffraction (the Airy disc, in
quadrature, in the light path's spot; against the pixels in camera.spot and
the photo); motion smear = speed × t. Assumes a still camera, one lens,
linear sensor. Can't show aberrations,
read noise, rolling-shutter skew beyond the slit, colour beyond §9.4. The
sensor's 9 × 6 patch is a stand-in for millions; the note says so.

**Budget:** sensor at 12 × 8 wells with photons, while `time` plays and
`zoom` glides: under 4 ms a frame at 880×620 (≤ 400 dots alive; dots are
one `<path>` per frame, not one element each).

## 5. Example lessons (the acceptance tests)

### A. "The exposure triangle" (beginner; bucket, iris, shutter, photo)

Prototype: `idea/lessons/exposure-triangle.json` (studio, Lessons tab:
`proto-camera-exposure-triangle`).

Values: `ap` (choice `f/2 f/2.8 f/4 f/5.6`), `sh` (choice
`1/60 1/125 1/250 1/500`), `gain` (choice `ISO 100 200 400 800`), `dark`
(stops less scene light, set by steps), `time` (play), `terms` (choice
`Bucket Photosite`). Formulas `fnum = 2*2^(ap/2)`, `speed = 500/2^(3-sh)`,
`light = 2^(3-ap-sh-dark)`, `bright = light*2^gain`. Every click is one
stop, so every goal lands exactly. Four choices per lever is the most that
fits at 420 px wide.

At most **two visuals per step**: at 880 × 620 the stage is about 490 px
wide, so two half-width items stack, and a third pushed the main one off
screen. The photosite stays; the second visual changes with the lever.

1. **A photo is collected light.** Bucket (`terms` 0) + photo. Press play:
   drops rain in, the level reaches the line, the photo comes up from black.
   Goal: reach the line. Lever: play.
2. **What the bucket really is.** The analogy converted: photosite, photons,
   charge, full-well capacity. Goal: flip Bucket → Photosite; the bucket
   morphs into the photosite. From here on `terms` is 1 (step 3 sets it
   too) and the text speaks in real terms. Lever: terms.
3. **The opening.** The iris replaces the photo. Predict: "Close it from
   f/2.8 to f/5.6. How full?" (still at the line / half / a quarter).
   Then click stops, or drag the dot beside the opening. Lever: aperture.
4. **Win the light back.** The shutter replaces the iris and fires in slow
   motion on each change. Goal: the photosite back at the line (1/60).
5. **Freeze the cyclist.** The photo replaces the shutter. Goal: 1/500 s
   and still enough charge (f/2). Levers: aperture, shutter.
6. **ISO lowers the line.** Dusk (2 stops). ISO doesn't add photons; it
   amplifies the charge. Choice: "What do you give up?" Each answer `shows`
   its cost. Lever: ISO.
7. **Your turn: night.** Goal: normal brightness at 1/500 s (f/2, ISO 800).

### B. "How a sensor makes a picture" (deep; sensor)

Prototype: `idea/lessons/sensor.json` (`proto-camera-sensor`).

Values: `zoom` (0–2, play), `time` (play), `light` (0.05–0.6 for the noise
step, 0.6–3 for the overflow step, redefined per step), `noise` (toggle,
revealed by a predict), `terms` (0, then 1 from step 3). One visual, full
width. 

1. **Lens off.** Goal: zoom from the camera to the chip to single wells.
2. **Which fill first?** The text says the cups are drawn from the side.
   Predict (sky / hill / same); the reveal plays the exposure.
3. **The real names.** `terms` → 1: photosite, photons, charge. Goal on
   `out.sky`: sky photosites between 40% and 60%.
4. **Counting is lumpy.** Dusk light. Predict "level or uneven?"; the reveal
   turns on real randomness. Light up to 0.6×: the levels even out, and no
   photosite reaches full (that's step 5's idea).
5. **Full is full.** Full-well capacity. Goal on `out.clipped`: fill some
   sky photosites; the extra photons are lost in `warn`.
6. **The photosites are the pixels.** Goal: zoom out; the levels become the
   picture, with no seam.

### C. "Why f/22 is soft" (photo, spot)

Prototype: `idea/lessons/diffraction.json` (`proto-camera-diffraction`).

1. **Sharper or softer?** A landscape at f/8 with the loupe, brightness
   held (`auto`). Predict f/22; the reveal closes to f/22 and it softens.
2. **Light bends at the edges.** `camera.spot` with `side`. Goal on
   `out.pixels`: the spot wider than two pixels (f/11 on).
3. **Smaller pixels, sooner.** f/2 on the camera's 6 µm pixels; predict
   for a phone's 1 µm; the reveal shows about three pixels.

### D. "Why a wide aperture blurs the background" (lightpath + iris + photo)
Kept from v1, rebuilt on the small parts (build last).

Between them: every component; predicts whose wrong answers show on the
visual; glides between steps (zoom, iris turning); both moments.

## 6. Edge cases

- f/22 and smaller: the opening never drops under 3 px; `number` still reads.
- f/1.4: blades fully retracted, ring stays visible; no blade pops out.
- Shutter 1/8000: slit narrower than 2 px is drawn at 2 px, `slit` stays true.
- Shutter 30 s with `phase` played: the slow-motion scale is fixed per part,
  so the curtains don't race; the timeline shows the gap.
- No light (`light` 0): no dots, empty wells, black photo with a hairline frame.
- Overexposed 10 stops: wells all full, dots stop landing (no pile-up), photo
  white; `clipped` 1.
- `time` scrubbed backwards: dots un-land in reverse order; no reshuffle.
- `zoom` at fractional values for long: nothing half-drawn; both LODs fade.
- `cols × rows` 1 × 1 vs 12 × 8 between steps: wells glide to their places.
- 315 px wide: labels thin, the wells keep ≥ 18 px, the camera body stays whole.
- Reduced motion: zoom and photons go straight to their end state.
- Theme switch: photo keeps its own palette (§9.6); everything else re-tokens.
- `terms` mid-move (0.3–0.7): half bucket, half photosite, words dipped out;
  never two words on top of each other.
- `camera.spot` at f/22 on 1 µm pixels: the spot is 30 pixels wide; the view
  widens to twice the spot and the grid fades to a texture below 3 px cells.
- Bucket drawn small (two items stacked at 420 px): its name keeps a fixed
  pixel gap under the drawing; the drawing grows room for it.

## 7. Not in scope, and build order

Not in scope: focal length and crop (later, as a `zoomlens` extra on the
light path), autofocus, flash and lighting, white balance and editing,
lens aberrations, video. Real photos (the `image` kit's job).

Build order, each with its first lesson, so a short build ships fewer
parts done well: (1) `camera.sensor` with lesson A step 1 and lesson B;
(2) `camera.iris`; (3) `camera.photo`; (4) `camera.shutter`, finishing A;
(5) `camera.lightpath` and lesson C.

## 8. Library

- **`d3-interpolate`** (`interpolateZoom`, van Wijk & Nuij smooth zoom):
  the camera move between scales. ISC, maintained, tiny.
- **Svelte + SVG** for all parts; `Glide`, `land`, `drawIn`, `fadeIn`,
  `placeLabels`, `reducedMotion` from `@explore/kit-core`.
- **Hand-rolled, unit-tested:** the light model (a dozen formulas), seeded
  photon arrival times (Poisson process, mulberry32), iris geometry.
- **From sketch, by idea not import:** the fit-to-frame transform and
  morph-by-id. If decision 2 goes to kit-core, these move with it.

## 9. Open questions and shared changes

1. **Shape of the kit.** (A) five small parts *(recommended)*; (B) one
   `camera.view` with `look` and zoom between looks; (C) sketch draws the
   mechanisms, the kit ships only the model and the photo.
2. **Where zoom-between-scales lives.** (A) inside `camera.sensor`; (B) a
   live viewport on `sketch.drawing`; (C) a kit-core zoom helper (levels +
   level of detail) that camera uses first and sketch, space and a future
   biology kit reuse *(recommended; a shared change)*.
3. **How complexity scales.** (A) extras off by default, `show: [...]` adds
   them *(recommended)*; (B) a `level: 1|2|3` preset; (C) separate beginner
   components.
4. **Handles on the visuals.** (A) one per part, only the natural gesture
   (iris edge, focus point) *(recommended)*; (B) none: levers only.
5. **Diffraction** (decided): modelled, always on, in
   the photo and the light path's spot, with `camera.spot` to explain it.
6. **Photo in dark mode** (decided): keeps daylight colours.
7. **Colour (`colour` extra).** A Bayer mosaic needs red, green and blue,
   which the five tones can't give. Proposal: allow three fixed hues inside
   the sensor's colour extra as "pictures of the world", like the photo.
   Without it, colour is out of v1.
8. **Beginner numbers.** Named choices (`f/2 … f/16`) or plain words
   (`wide … narrow`) on step 1? Proposal: words in the first step of a
   beginner lesson, camera numbers from the second.

Shared changes this needs:

- **Choice and stepper taps should glide.** Today `setValue` applies a
  tapped choice at once (`workspace/src/runtime/learner.ts`), so the iris
  would snap from f/4 to f/8. Beginner levers are choices, so this matters
  most here. Proposal: discrete learner changes glide 520ms like a step.
  Meanwhile the parts can't fix it without tweening (which style.md forbids).
  **The prototypes assume this change:** their pages slide clicked values
  themselves, so the lessons feel as they would once it lands. Without it,
  every stop click in lesson A jumps.
- **Log values:** with `scale: "log"`, `f` and `t` could be
  bare, draggable values. Meanwhile parts accept `f`/`t` and the iris handle
  writes back only when `f` is a bare value; lessons use choices.
- **Zoom helper in kit-core** if decision 2 goes to (C).
- **Iris `stop` field.** Lesson A's aperture is a choice, so the iris takes
  `stop` (whole stops from f/2) as well as `f`, and a drag writes back the
  nearest stop on release while the blades follow the finger. Small, inside
  the kit; listed because it's how a choice lever gets a handle.

What the prototypes taught (from going through both lessons as a learner):

- **Linear sliders don't work for exposure.** 1/15–1/1000 s on a slider puts
  1/60 in the first 5% of the track, and a goal like "1/500 and still at the
  line" is a sliver the engine's reachability check misses (`engine/src/
  quality.ts` samples 41 points per value), so the step was rejected. Stops
  as choices fix both. Log values (above) would allow sliders later.
- **Two visuals per step at most** at 880 × 620 (see lesson A).
- **Five or more choice buttons truncate** at 420 px ("f/2…"); four fit.
- **A wrong predict goes straight to the reveal** in these prototypes: the
  readout reads 25% (f/5.6) within 150 ms of picking "Half as full", so the
  answer's `shows` (f/4, 50%) never appears. Either `proto.frame` doesn't
  draw `shows`, or the predict flow reveals at once; check before building,
  since "wrong answers show their consequence" is a core lesson rule.
- **Feedback and option text don't render markdown**; `*word*` showed
  literally. The lessons now use plain text there.
