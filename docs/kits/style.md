# Style: how a kit looks, moves and behaves

The concrete rules behind [principles.md](principles.md). Rules marked **(gate)**
are enforced by `pnpm kit:check`; the rest are checked in review. When review
finds something a gate could have caught, we add the gate.

## Colour

- Use only the theme tokens from `kits/core/src/theme/theme.css` (`var(--exa-…)`).
  No hex, `rgb()` or named colours in kit code. **(gate)** Libraries that need
  plain colour strings read the tokens at runtime (see `readPalette`), and
  re-read them on a theme change.
- Five tones, and what they mean everywhere:
  - `ink`: the main thing.
  - `accent`: what's live, chosen or newest.
  - `muted`: context, guides and old states.
  - `ok`: right or reached.
  - `warn`: wrong, or a problem in the thing being modelled.
  - `accent-2`: the other kind beside accent, with no judgement in it: a
    reply against a request, the second species, the other force. Use it
    for a pair, not as a sixth highlight.

  A kit's schema exposes these tone names, never colours. **(gate)** Views
  colour a part with the shared classes `t-<tone>` (and `hue-<hue>`), which
  set `--tone` (`kits/core/src/theme/colours.css`); draw with
  `var(--tone)` and don't copy the class list into the kit.
- Temperature has its own four tones, for pictures of real things: `cold`,
  `cool`, `warm`, `hot` (`--exa-cold` … `--exa-hot`, each 3:1 or more on the
  stage in both themes). A part whose colour follows a value takes `heat`
  (0 cold to 1 hot), drawn with `heatColour` from `@explore/kit-core`, which mixes
  between the four in OKLab so the middle reads as a quiet neither-nor.
  Sketch shapes and flow edges take `heat`; sketch and flow take the four tones.
- Hues are real-world colours for drawings of real things, beside the
  tones: `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`,
  `pink`, `brown`, `grey`, `gold`, `silver`, `copper`, `skin-light`,
  `skin-mid`, `skin-deep` (`--exa-hue-<name>`, muted, 3:1 or more on the
  stage in both themes). Only sketch takes them, as `hue`. Tone says what a
  part means, hue what it looks like; accent still marks what's live.
- Every tone and hue is checked by `kits/core/test/colours.test.ts`: 3:1 on
  the stage in both themes, and colours drawn side by side kept apart for
  deuteranopes and protanopes. Change a colour there, not by eye alone.
- Icons: `Icon` from `@explore/kit-core/ui` draws one of the offline icons
  (IconOven's round line set, `kits/core/src/icons`) by name, at the stage's
  stroke weights, in `currentColor`. Find names with `findIcons`; agents use
  `list_kits({ icons: "pump" })`. Never list them all in a schema or guide.
- One accent at a time draws the eye. If everything is accent, nothing is.
- Panels that hold a visual are `--exa-stock`; text on them gets a halo in
  `--exa-stock` (`paint-order: stroke` in SVG, or the shared text-shadow) so a
  line passing behind never makes it hard to read. Text on anything else (a
  photo, a dark or coloured fill) gets no halo or one in that fill's colour:
  a pale halo on a dark ground smears the letters.
- Light and dark must both look intentional. Every kit is reviewed in both.

## Type

- UI and labels: `--exa-f-ui` (Figtree). Numbers: `--exa-f-num` with
  `tabular-nums`, so changing digits don't jiggle. Math symbols and variables:
  `--exa-f-math`, italic.
- Sizes on the stage: 11px axis numbers, 11.5–12.5px notes and values, 13px
  labels, 14px names. Nothing under 11px. **(gate)**
- Labels are a few words. Sentences belong in the step text, not on the visual.

## Lines and shapes

- Strokes are `--exa-stroke` for the main shape, `--exa-stroke-2` for
  secondary lines, and `--exa-stroke-1` for axes and grid.
- Round caps and joins. Corners use the theme radii.
- Dashed means a guide, a reference or "what it was". Solid means "what it is".
  One exception, because it's the convention people already know: the hidden
  edges of a solid are dashed.
- Shapes are simple and geometric. No drop shadows or gradients on the stage,
  except a soft glow to mark what's live. A solid's faces may each take one
  flat tint (a token mixed with `--exa-stock`) by which way they face.
- **Pictures of the world** (a rendered photo, a sound's spectrogram) are
  content, not chrome: they may blur, glow and use soft masks, because that is
  what's being taught. Their frame, labels and overlays follow every rule
  here.

## Layout inside a component

- Fill the box you're given, keep a margin, and stay inside the frame at
  every size from 240px wide up. **(gate: nothing outside its frame)**
- That includes effects: rings, glows and shadows on a frame or a part draw
  inward (`inset`), because the stage clips anything outside, and a frame
  often fills the stage.
- Labels never overlap each other or sit on a point. **(gate)** They keep off
  lines where they can. Use a placement helper that scores candidate spots
  (`placeLabels` in `@explore/kit-core`) rather than fixed offsets.
- At small sizes, drop optional detail (thin out numbers, hide secondary
  labels) instead of shrinking everything.

## Motion

Motion is how the learner sees what changed. It is never decoration.

- **First appearance:** things draw in, layered. Frame first, then the main
  stroke, then points, then derived lines, then labels. Offset by
  `ctx.enterDelay` and use `BEAT`, `drawIn`, `fadeIn` and `land` from
  `@explore/kit-core`.
- **Change:** anything that exists before and after a change moves from where
  it was to where it is. It doesn't vanish and reappear, and it doesn't draw in
  again. **(gate: no redraws of things already on screen)** Only genuinely new
  things draw in, after the moving things have landed.
- **Values:** lesson values glide (about 520ms, ease-out). A component follows
  them every frame; it never animates on its own to "catch up" afterwards.
  **(gate: nothing jumps on its own)**
- **Scales don't chase the learner.** A scale or axis fit to what the learner
  is moving (zoomed to the fullest bar) lags behind the drag and readjusts
  after they let go: the picture moves with no hand on it. Set a scale by what
  the step fixes (the pool, the value's range), not by live values; if it must
  change mid-drag, it changes in the same frame, never in a glide after.
  **(gate: a kit's own browser test drags with a real pointer and samples
  through release + 1s, e.g. `kits/flow/test/browser/distribution-settle.mjs`;
  kit:check runs `kits/<id>/test/browser/*.mjs`)**
- **Consequences:** a structural change that a value set off (a route
  switching once a cost passes another, a lost packet fading) may carry on
  animating after the value stops, as long as it moves smoothly over a few
  hundred ms. What's never allowed is a still thing jumping in one frame.
- **Settling:** if something must reposition once motion stops (a label
  finding a clear spot), it glides there. It never jumps.
- **Counts:** when a whole number changes, the new item arrives with a small
  landing (`land`) and the newest is highlighted in accent. This is the
  benchmark feeling.
- Honour `prefers-reduced-motion`: no draw-ins or glides, just the end state.

## Interaction

- **Handles draw above everything they sit on** (boxes, words, other
  shapes), and words never take the mouse (`pointer-events: none`), so a
  press on a handle always reaches it. At every window size a handle must be
  reachable: nothing covers it, even scrolled into view. **(gate)**
- **A dragged handle stays under the pointer**, along its track, frame by
  frame. It never slides back while the pointer moves on, lags behind, or is
  redrawn mid-drag. Everything it moves follows in the same frame. **(gate)**
- **Two views of one scene stay in step.** If dragging in one view doesn't
  change the other, the lesson can't share them; rethink the design. **(gate)**
- **Tap targets.** Whatever the learner presses or drags takes the press
  over at least 24×24 px in a desktop window and 44×44 px in a narrow one
  (under 620 wide: a phone) or under a finger: the `--exa-hit` token. The
  visual can stay small; its hit area can't. On an SVG handle, put a
  transparent hit circle sized by kit-core's `minHit` (`<circle class="hit"
  use:minHit={12} />`, no `r`): it grows when the drawing is shown small.
  On a small HTML control, add the class `exa-hit` (a centred halo; the
  control mustn't clip with `overflow: hidden`, and a scrolling panel's edge
  clips it, so a control at that edge is itself `--exa-hit` tall). Leave
  neighbours room: two handles closer than the minimum split the space
  between them. **(gate: `scripts/taps.mjs`, and kit:check's tap sizes)**

- What can be dragged looks it: a filled handle with a ring, `grab` cursor, a
  hover lift. What can't be dragged has none of these.
- What can be clicked (to switch something on or off: cut a link, open a
  valve) shows a small ringed handle at its middle, a `pointer` cursor and a
  hover emphasis (thicker or brighter). It's focusable with Tab and toggles
  with Enter or Space.
- Drags are smooth (follow the pointer every frame), snap only where snapping
  teaches something, and report a human summary when they settle ("Moved the
  lens to 40 mm").
- Every input also works from the keyboard. Every value it changes can be set
  by the AI through state or a lesson value too, so lessons can drive it.
- Controls that wait for an answer are hidden, not greyed out.

## States every component must look right in

Every component is reviewed, and where possible gated, in each of these:

1. First open (draw-in), and opened straight onto a later step.
2. Going to the next step, and coming back to it.
3. Mid-drag and mid-play.
4. After a wrong answer, and after the right one.
5. Undo back to the start, and reset.
6. Extremes: every value at its min and its max, empty and full.
7. Window sizes 880×620 and 420×720, in light and dark.

## Words

- Field names and descriptions in the schema are written for the AI. Each
  field says what it's for and when to use it, with an example. **(gate: every
  field is described)**
- Error messages say what to do: "No group 'kids'; groups are 'people',
  'coins'", not "invalid reference".
- Summaries of learner actions are written for a person: "Dragged P to
  (0.6, 0.4); slope 1.2".
