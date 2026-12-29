# Kit spec: sketch

One component, `sketch.drawing`: the custom-visual escape hatch. When no kit
draws an idea, the AI draws it from a few primitives in its own units, and
every number in it can follow a lesson value.

## 1. Why this kit exists

Early on, most questions have no kit that draws them. Math draws graphs and
constructions; diagram draws counted things and links; flow will draw boxes
and arrows. None of them can draw a photo's composition, a heart's chambers,
a knitting chart, a colour wheel or a page of a database table. Stretching
them would break their models: a plot has axes and units that mean something,
and a scene lays items out itself. Sketch adds what they can't: **free
placement** (the AI decides where things go), **free shapes** (smooth
outlines, wedges, symbol grids) and **every number live**, so a drawing the
AI made five seconds ago can still move, squeeze, turn and fade as the lesson
plays. It stays a schematic tool. When a kit that models the idea exists,
the AI uses that kit instead.

## 2. Topics it unlocks

1. "What's the rule of thirds, and why does it work?" (photography)
2. "How does my heart pump blood?" (biology)
3. "How do I read a knitting chart?" (craft)
4. "What makes colours complementary?" (art; needs the hue decision in §9)
5. "What does a database index actually do?" (computing: a table of rows, a scan versus a jump)
6. "How do layers and masks work in Photoshop?" (editing: stacked rects that fade and slide)
7. "Why does a knight move the way it does?" (chess: a board grid, a piece you drag)
8. "How does a lock and key / pin tumbler work?" (mechanics: pins that rise with a value)
9. "What does a pixel grid have to do with resolution?" (imaging: the same picture on 8×8 and 16×16 grids)
10. "How do the phases of the moon happen?" (astronomy: a lit wedge that sweeps as a value plays)

## 3. The memorable moment

The learner presses play on a heart the AI drew a minute ago and it **beats**:
the upper chambers squeeze, the valves flick shut, blood dots move on into the
lower chambers, and those squeeze in turn. Then they drag the beat slider to
slow it down and stop it at the moment a valve closes. Everything in the
drawing is driven by the same `beat` value, so it moves as one.
The same idea works in any drawing: one dragged handle sets one value, and the
whole picture moves around it.

## 4. Components

### `sketch.drawing`

**Draws:** shapes the AI places on a frame in its own units, fitted to the box.

**State, sketched** (a good drawing from four fields):

| Field | Default | What it is |
|---|---|---|
| `frame` | `[100, 75]` | Width and height of the drawing in the AI's units. Sets the aspect ratio. |
| `yUp` | `false` | `false`: origin top-left, y down (like SVG and screens). `true`: origin bottom-left, y up (like a graph). |
| `shapes` | required | The drawing, in order: later shapes are drawn on top. |
| `focus` | `[]` | Ids of the shapes this step is about: they get the soft accent glow and their labels turn accent. Changes between steps cross-fade. |
| `note` | none | A one-line honesty note shown under the drawing, e.g. "Simplified: real chambers aren't this shape." |
| `details` | `[]` | Parts the learner can tap for more: up to 8 of `{ title, text, parts }`. See "Explore the parts" below. |

**The coordinate system.**
- The frame is fitted with **one uniform scale** (circles stay round, angles
  stay true), centred, inside a 16px margin. The margin is extra room for
  labels and overhang. Extra space on the long side stays plain `--exa-stock`
  and is never stretched.
- **Shapes scale with the box. Strokes, text, corner radii and handles do
  not.** Strokes use `vector-effect: non-scaling-stroke` and the theme stroke
  tokens; text uses the style.md sizes in px. A drawing at 240px wide has the
  same line weights and readable words as one at 880px, just closer together.
- Angles are in degrees, with 0 pointing right. They turn clockwise when y
  is down and anticlockwise when `yUp` is true, which is what the AI expects
  in each system. Text never flips or mirrors.
- A `group` or `handle` places its children **relative to its own x, y**, and
  rotates and scales them about that point. A group's x, y default to (0, 0),
  so children of an unmoved group use the frame's coordinates.
- `rect` is `x, y, w, h`: it covers x to x+w and y to y+h. That reads the
  same with y up or down, and a live `h` grows the rect away from its base (a
  bar, a tank filling).

**The vocabulary: nine drawing kinds, plus `icon` and `section`, and nothing else.**

| Kind | Fields (beyond the shared ones) | For |
|---|---|---|
| `rect` | `x, y, w, h`, `corners: "round" \| "square"` | frames, pages, bars, layers |
| `circle` | `x, y, r` (or `r: [rx, ry]` for an ellipse), `sweep: [from, to]`, `inner` | dots, discs, rings, wedges, pie slices, a moon's lit part |
| `line` | `from: [x, y], to: [x, y]`, `bend` (−1…1), `arrow: "none" \| "end" \| "start" \| "both"` | rules, guides, valves, hands |
| `arrow` | as `line`, with `arrow` defaulting to `"end"` | flow, direction, forces drawn schematically |
| `path` | `points: [[x, y], …]` (2–64), `closed`, `smooth`, `arrow` (open paths) | outlines, organs, leaves, routes, polygons |
| `text` | `x, y`, `text` (≤32 chars, `{}` writes `value`), `value`, `digits`, `size: "small" \| "normal" \| "large"`, `align` | titles, a live number on the drawing |
| `group` | `x, y, rotate, scale, opacity`, `children` | parts that move, turn or fade together |
| `handle` | `x, y` or `around: [cx, cy], r, angle`; `snap`, `children` | what the learner drags |
| `grid` | `x, y, cell, rows, cols`, `cells`, `key`, `checker`, `numbers`, `from`, `snake`, `shown`, `row`, `col` | knitting charts, boards, pixels, tables, seats |

**`section`: a side-on cut through ground and water.** One more kind, at the top
level only, for canals and locks, a dam, tanks joined by a pipe, a flood barrier:
anything where water stands at different levels behind barriers. The AI writes
the numbers; the kit draws every join, so nothing is hand-placed:

| Field | What it is |
|---|---|
| `x`, `y` | Left end, and the base (bottom of the ground). Every height is measured up from `y`. |
| `reaches` | 1–6 bodies of water, left to right: `{ id, w, floor, level, bank, label }`. `level` is usually live. |
| `gates` | One between each pair of reaches: `{ id, open, paddle, head, label }`, each number live. |
| `thick` | Gate thickness; about a fiftieth of the section's length unless set. |

- A gate stands wholly on the higher of its two floors (the sill), its face flush
  with the step, and rises from the sill to above both banks. It never straddles
  a step.
- Each reach's water runs exactly from gate face to gate face, from its floor to
  its level, and is never drawn above its bank. At or below its floor it is dry.
- Shut, a gate is solid (ink outline, soft fill). As `open` goes to 1 it cross-fades
  to a dashed outline and water fills its slot with one surface across it, so an
  open gate can't read as a wall. Open a gate only between equal levels.
- `paddle` opens a slot at the gate's foot; while the levels differ, water shows
  running through it from the high side to the low side.
- `head` (live 0–1) marks the level difference: a dashed line at the higher level,
  the gap between the surfaces, and an arrow for the push of the deeper water on
  the gate (net pressure, the difference of the squared depths above the sill),
  which shrinks to nothing as the levels meet.
- Look: one language with the rest of Explore Anything. Ground is a soft earth wash under an
  ink bed line; banks behind the water are a muted wash with a fine coping line;
  water is a soft blue wash with a blue surface line. No solid masses.
- Names: a reach's name sits low in its water, or on the bank wall above it, or
  waits until it fits at this size; a gate's name sits just above it.
- The same reaches and gates always draw the same parts, so values moving or a
  step changing never make a part draw in again. Reach and gate ids work in
  `focus`, `details` and beats.
- A boat or float is the lesson's own handle: its y is the level of the reach it
  is in (`examples/canal-lock.json`).

Shared fields (all optional): `id`, `tone` (`ink` `accent` `muted` `ok` `warn`,
default `ink`), `fill: "none" | "soft" | "solid"` (default `soft` for closed
shapes), `line: "solid" | "dashed" | "none"`, `weight: "fine" | "normal" | "bold"`
(→ `--exa-stroke-1/2/…`, default `normal`), `opacity` (0–1), `rotate`, `label`
(≤24 chars, placed by the kit).

**Defaults that keep an AI-placed drawing clean:**
- **Tones only.** A `soft` fill is the tone mixed into `--exa-stock` (about
  14% light, 22% dark). A `solid` fill is the tone itself. Strokes use the
  tone. Round caps and joins everywhere. Dashed means guide or "what it was".
- **Corners.** A `rect` is rounded by default: 6px on screen, capped at a
  quarter of its shorter side. Grid cells are square.
- **Words.** Text uses the style.md sizes: small 12px, normal 13px, large
  16px (600 weight), and never anything under 11px. Every word gets a
  `--exa-stock` halo (`paint-order: stroke`). Words on a solid fill are drawn
  in `--exa-surface` with no halo. Numbers use `tabular-nums`.
- **Labels are placed, not positioned.** A shape's `label` is set inside the
  shape when it fits. Otherwise it goes to the clearest of eight spots around
  it, scored against other labels, shapes' edges and the frame (the approach
  of `Labels` in the math kit). Labels glide when they move. When the box is
  too small, labels of `muted` shapes hide first, then the rest in reverse
  list order, before anything shrinks. Free `text` stays where it is put.
  Things that move or flash with a lesson value don't make labels hop: circles
  whose place follows a value are passed over, and a shape with no outline
  (`line: "none"`) whose opacity follows a value (a spark's flash, a glow) only
  steers where a label first goes, never moving or hiding it. Fading lines,
  arrows and words still push labels like anything else drawn.
- **Grids degrade.** Cell symbols hide below 10px cells. Edge numbers thin out
  (every 2nd, then every 5th) below 16px cells.
- **Draw order is list order.** Handles are always on top, then labels.

**Live:** any number in `shapes` (positions, sizes, points, angles, `sweep`,
`bend`, `opacity`, `scale`, `value`, a grid's `shown`, `row` and `col`)
can be `{"=": "…"}`. Comparisons work, so `opacity: {"=": "step >= 2"}`
shows a shape from step 2.

| Change | How it moves |
|---|---|
| A lesson value glides, plays or is dragged | Rendered straight from state every frame. No tween of its own. |
| A step changes a literal number on a shape with the same `id` | Glides 520ms (same easing as values). |
| A `path` changes its point count | Both outlines are resampled by arc length to the same count, then morphed. |
| Tone, fill, line or weight changes | Cross-fades over 350ms (CSS transition). |
| Text content changes | Old fades out and new fades in, at the same spot. A changing `value` just updates its digits. |
| A shape moves into or out of a group (same `id`) | Glides in frame coordinates, because ids are global. |
| New `id` | Draws in after the moving shapes land (from ~400ms), 40ms apart in list order. |
| An `id` disappears | Fades over 220ms, and small shapes shrink as they go. |
| Same `id`, different kind | The old shape fades and the new one draws in. |
| Grid `shown` steps | Each new cell lands (`land`), and the newest is accent: the benchmark count feeling. |
| Grid `row` / `col` (a focus band) | Snaps to the nearest whole row and glides there over 200ms, so the band steps from row to row and doesn't smear. |

Shapes without an `id` are matched by kind and position within their parent.
The descriptions tell the AI to give ids to anything a later step changes.

**First appearance** is layered automatically, so the AI never choreographs.
Each layer follows the `BEAT` offsets from `ctx.enterDelay`. Frame: grids,
`muted` and dashed shapes fade in. Stroke: outlines `drawIn` in list order,
then their fills fade in under them. Point: handles and small circles land.
Derived: `accent` shapes. Label: text and labels fade in. With reduced
motion, everything shows its end state at once.

**Learner can:**
- **Drag a handle.** A handle with no children draws the standard draggable
  point: a filled accent dot with a ring, a grab cursor and a lift on hover,
  identical to the math kit's draggable points. A handle with `children`
  makes those shapes the thing to grab (the subject of a photo, a chess
  piece), and keeps a small handle dot at its anchor so it still looks
  draggable.
- **Constraints come from the fields.** An axis written as a bare value
  (`x: {"=": "sx"}`) is free; an axis written as a number is fixed. So
  `y: 40` makes a horizontal slider. With `around`, the handle moves on a
  circle and sets `angle` (a dial, a hue, a clock hand).
- **`snap`** is a step in units, or a grid's id, which snaps to cell centres.
  The engine clamps to the value's min and max, and the view renders from
  state, so the handle stops at the bound without jumping back.
- **Keyboard:** handles take focus. Arrow keys move by `snap` (or 1% of the
  frame, or 5°), and Shift moves ten times as far.
- **Summary** when the drag settles: "Moved the subject to (50, 33)", "Turned
  hue to 210°", "Moved the knight to row 3, column 2".
- Handles are top-level only, so their paths stay `shapes.<id>.x`.

**Explore the parts (`details`).** An explainer with depth on demand: the step
text says what matters, and each named part opens a short paragraph about
itself when the learner taps it. Each detail is `{ title ≤24, text ≤220,
parts: [ids] }`; a group's id covers its children.
- The box round each detail's parts (padded to at least 24px) is a tap
  target, smallest on top. A mouse hover glows the parts and draws a dashed
  outline round the box; a tap opens or closes the detail and keeps the glow.
- A row of buttons under the drawing names every part. It's always visible,
  which is the cue on touch screens, and it's the keyboard and screen-reader
  way in: `aria-pressed`, Enter or Space opens, Escape closes, and the open
  text is read through a polite live region. The hotspots themselves are
  `aria-hidden`.
- Roomy box: the words go under the buttons, in a spot as tall as the longest
  detail, so nothing moves when one opens. With nothing open, that spot says
  "Tap a part of the drawing, or a name above, to see what it does."
- Compact box (the roomy words would leave the drawing under ~55% of the
  height, e.g. a phone): one row of buttons that scrolls sideways, and the open
  text floats as a card over the side of the drawing away from the part, with
  a close button.
- The open detail stays open across steps while a part with the same title
  exists. Opening one calls `ctx.record('Opened "<title>" on the drawing',
  { detail })`, so the AI sees what the learner explored in its activity.
  Nothing is published, and no goal can check it: exploring is optional
  reading, never a task.
- Write each text so it stays true at any value (rules, not this moment's
  numbers). Checks: every part id must exist, titles must be unique.

**Publishes:** `shapes.*.x`, `shapes.*.y` (handles); `shapes.*.angle` (handles
with `around`); `shapes.*.row`, `shapes.*.col` (handles snapped to a grid);
`shapes.*.shown` (grids).

**Inputs:** the same handle fields and a grid's `shown`, so bindings can drive
them.

**Honesty:** the drawing models nothing. It shows what the AI placed. The
spec's `model` says so ("A schematic drawn for this lesson: shapes, sizes and
motion are what the lesson set, not measured or simulated."). When a drawing
simplifies something real, the AI puts a one-line `note` on it. The teaching
tips tell the AI to use a modelling kit when one exists. Nothing in sketch
should look like a simulation it isn't.

**Validation says what to do:** shapes are `.strict()` per kind, so an unknown
field gets a message, not a silent drop. Examples:
- "`stroke` isn't a rect field; colours come from `tone`: ink, accent,
  muted, ok, warn."
- "Unknown kind `polygon`; use `path` with `closed: true`. Kinds are rect,
  circle, line, arrow, path, text, group, handle, grid."
- "Row 3 has 11 cells; the grid has 12 columns."
- "'z' in row 2 isn't in the key; the key has '.', 'x', 'o'."
- "Handles go at the top level, not inside a group."
- "`ab` is used twice; ids must be unique across the drawing."
- "This shape is entirely outside the frame [0–100 × 0–75]."

## 5. Example lessons (the acceptance tests)

1. **`heart.json`, "How your heart pumps" (biology; the memorable moment).**
   Four smooth `path` chambers in a `group`. Their points are live in
   `beat`, so they squeeze. The valves are `line`s that rotate with `beat`.
   Blood is `circle` dots whose x, y follow `beat`. Flow is shown with
   `arrow`s that bend, and the chambers have labels and a `focus`. The
   steps: the four rooms draw in. Then a predict: "When the lower chambers
   squeeze, where does the blood go?" A wrong answer ("back up") reveals a
   dashed `warn` arrow pushing back up, and the valve swings shut against it.
   Next, `beat` plays and loops, and the heart beats. Last, a goal: "Stop
   the beat as the valves between the chambers close."
2. **`rule-of-thirds.json`, "Where to put the subject" (photography).** The
   frame is `[150, 100]`: a `rect` photo, a horizon `handle` that drags in
   y only, and a subject `handle` whose `children` are a person made of a
   circle and a path. The thirds lines are dashed `muted` lines that draw in
   on step 2, while the subject glides from the centre (a visible change
   between steps, not a swap). Goal: drag the subject onto a thirds crossing;
   the crossing's ring turns `ok`. Predict: "There's a dramatic sky. Where
   should the horizon go?" A wrong answer glides the horizon there, and the
   sky shrinks to a strip.
3. **`knitting-chart.json`, "Reading a knitting chart" (craft).** A 12 × 8
   `grid` with a `key` (`.` knit is blank, `o` purl is a dot, `/` k2tog is a
   slash, `O` yarn over is a ring). Numbers start from the bottom right and
   run in a `snake`. A legend is made of small `rect`s and `text`. The
   steps: predict which corner you start from. A wrong answer moves the
   `row` and `col` band to that corner in `warn`, then it glides to the
   bottom right. Next, a played `stitch` value drives `shown`: stitches land
   one by one along row 1, then back along row 2, with a live `text` count.
   Last, estimate how many stitches row 5 has after its decreases.

Together they use all nine kinds. The play-tester replays them at 880×620 and
420×720, in light and dark.

## 6. Edge cases

- **Extreme aspect ratios.** A frame of `[400, 20]` in a 420×720 box is a
  thin strip with readable words, and nothing goes outside the box.
- **Zero or negative sizes from live values.** `w` or `h` crossing 0 draws
  the rect flipped (normalised) and doesn't vanish or throw. `r` at 0 hides
  the circle, and so does a sweep of 0. A path whose points all coincide
  draws nothing and logs nothing.
- **NaN or ∞ from a formula.** The shape holds its last good geometry for that
  frame, and is never drawn at 0,0.
- **A full sweep.** `sweep: [0, 360]` and beyond draw a full ring. `[30, 30]`
  draws nothing. A negative sweep goes the other way.
- **Path morphs.** Morphing 3 points to 64, an open path becoming closed, and
  a smooth path becoming straight all glide and don't pop.
- **The largest grid.** 40 × 40, with `shown` played from 0 to 1600, keeps 60fps.
  Cells are drawn as one path per key symbol, not 1600 elements.
- **A tiny box.** At 240px wide, the labels of muted shapes hide first and
  grid symbols drop out. Nothing goes under 11px, and no text overlaps.
- **Long words.** A 32-character text or 24-character label at the frame's
  edge is kept inside the box; the frame is never clipped mid-word.
- **Overlap.** A label whose shape is covered by a later shape still finds a
  clear spot. Two handles on the same spot can both be grabbed: the last
  dragged one is raised.
- **Drags at the bounds.** Dragging past a value's max stops at the max
  without jitter. A handle on `around` dragged through the centre doesn't
  spin wildly.
- **yUp switched between steps.** Shapes glide to their mirrored places;
  nothing redraws.
- **Ids.** Ids that are reused across nesting levels are rejected. A step
  that drops ids falls back to index matching without popping.
- **Snap to a grid that is removed** in a later step: the handle keeps its last
  x, y, and its row and col publish `null`.
- **Reduced motion.** All of the above jump to the end state, with no
  draw-ins.

## 7. Not in scope

Sketch is primitives, not a drawing program. The size of the vocabulary is
fixed: **nine drawing kinds plus `icon` and `section`, eight shared style fields,
five tones**. Adding a kind
or a field needs a spec change. It deliberately has none of these:

- SVG path strings (`d`), `transform` strings or matrices, `viewBox`, or any
  raw SVG or CSS. Paths are point lists, so they validate, go live and morph.
- Colours, gradients, patterns, filters, shadows, blend modes, masks or clip
  paths. Tones only (and see §9 for `hue`).
- Stroke widths in px, dash arrays, fonts, font sizes in px, or letter
  spacing. These come from weights, sizes and the theme.
- Images, icons, emoji sets or chess-piece artwork. Grid cells take 1–2
  letters instead (K, Q, N).
- Its own animation: keyframes, durations, easing, delays or loops. Motion
  comes only from lesson values (with `play` and `loop`) and step changes.
- Free click handlers or hover tooltips. Tapping a part only opens its
  `details` text; "name the parts" as a quiz would be a task
  type, not a sketch feature.
- z-index (list order is draw order), layers, or blend modes.
- Physics, layout, routing or anything that models. Use physics, flow or
  diagram for those.
- Wrapping text and paragraphs. Sentences go in the step text.

**Limits:** 80 shapes in all (children count), groups nested 2 deep, 64 points
per path, grids up to 40 × 40, text up to 32 characters, labels up to 24.

## 8. Library

- **`d3-shape`** (ISC, maintained, tree-shakable, ~10 kB used). Its
  `curveCatmullRom` (and the closed version) makes smooth paths that pass
  through the AI's points, and `arc` makes wedges, rings and pie slices with
  rounded corners. These two are the hard geometry here, and it does both
  well.
- **Svelte and plain SVG** for everything else, like `diagram.scene`.
  Transforms come from the fitted scale. Strokes are non-scaling. Motion uses
  `drawIn`, `fadeIn` and `land` from `@explore/kit-core` and a `Glide` like the
  diagram kit's.
- **Hand-rolled, small and unit-tested:** the frame fit, path resampling for
  morphs (arc-length resampling of point lists is short), and grid
  addressing (`from`, `snake`, row and col numbering). No library is worth
  adding for these, and none fits point lists exactly. Flubber was rejected
  because it is unmaintained and works on SVG strings.
- **Label placement:** a small candidate-scoring placer in the kit, modelled
  on `kits/math/src/shared/jsx/labels.ts`. That file is tied to JSXGraph,
  so it can't be imported. See §9.

## 9. Open decisions and shared changes (for review)

1. **`hue`.** Colour theory (topic 4) can't be taught with
   five tones. The proposal is an optional `hue` (0–360, live) on fills,
   allowed only when colour is what's being taught. It would render as
   `oklch(from var(--exa-accent) l c <hue>)`, so it keeps the theme's
   lightness and chroma in light and dark. It's a number, not a colour
   string, so the AI still can't write hex. The honesty note would be:
   "hue angle in a perceptual colour space; painters' RYB wheels place
   complements differently". Without it, the colour wheel drops out and
   example 3 stays the knitting chart.
   **Since decided:** named `hue`s paint real things, and an optional `rgb:
   [r, g, b]` (0–255, each live) paints an exact screen colour for lessons
   where colour is the subject (`examples/colour-palette.json`). It overrides
   tone, hue and heat, a group passes it to its parts, a handle shows it in its
   dot, and words in it have no halo so text contrast is true. It's written in
   one file (`drawing/trueColour.ts`), the only one the colour hygiene rule
   lets build a colour.
2. **The shared context needs to say which fields are live (needs a shared
   change).** Sketch must glide a literal changed by a step, but follow a
   live value frame by frame. The view only sees resolved numbers, so it
   can't tell the two apart: both arrive as a new state. The engine knows
   (`item.live`). The proposal is a read-only `ctx.live: ReadonlySet<string>`
   of state paths that follow lesson values. It would be added in
   `kits/core/src/context.ts` and filled in by the workspace. Until then,
   sketch would use a heuristic: changes that arrive frame after frame are
   followed, and a lone change glides. That's fragile, because the first
   frame of a value's glide looks like a lone change.
3. **A shared label placer (worth doing).** The math kit's scorer is the right
   idea but can't be reused outside JSXGraph. A renderer-free version in
   `kits/core` would serve sketch, flow and space.
