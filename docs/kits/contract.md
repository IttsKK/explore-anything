# The kit contract

How a component plugs into Explore Anything. Built-in kits and community kits use the same
format.

```
kits/<id>/
  SPEC.md                 the kit's spec (spec-template.md)
  package.json            @explore/kit-<id>; exports "." → src/manifest.ts, "./ui" → src/ui.ts
  src/manifest.ts         defineKit({ id, name, version, goodFor, teaching, components }); pure, no rendering
  src/ui.ts               { manifest, views: { <type>: View } }
  src/<type>/spec.ts      defineComponent({...})
  src/<type>/View.svelte
  test/                   unit tests (vitest)
  examples/*.json         example lessons: { title, plan: [titles], steps: [write_step content] }
```

The app discovers every `kits/*/src/ui.ts` by itself. The MCP server needs
`node scripts/register-kit.mjs <id>`, then `pnpm install`.

## The manifest

- `goodFor`: short phrases the AI reads to decide when to use the kit.
- `teaching`: one-line tips for the AI, added to the instructions it gets when
  it connects. Use them to say when to reach for the kit, and the one or two
  things that make lessons with it good. For example: "Counting and small
  simulations start concrete with a diagram scene … Then move to the graph or
  formula."

## A component spec (`spec.ts`)

| Field | Purpose |
|---|---|
| `state`, `display` | zod schemas. Every field has a `.describe()` for the AI. Defaults should give a good visual from almost no options. Validate in `superRefine` with messages that say what to do. |
| `size`, `minWidth` | Default footprint on the 4-column grid. Below `minWidth` px (360 at most) the layout reflows instead of shrinking it. |
| `aspect` | Optional, height ÷ width. When a narrow window stacks the panel, a picture that needs height asks for it here. |
| `properties` | Checkable values, published by the view (`*` matches one path segment). Goals, readouts and bindings read them. |
| `inputs` | State paths bindings may drive. Arrays are addressed by element id, e.g. `points.P.x`. |
| `actions` | Named actions, e.g. `launch`. |
| `model` | Required for anything that simulates or approximates: what it models, what it assumes, what it can't show. The AI reads it (`list_kits`) so it doesn't overclaim; the learner doesn't see it. Anything the learner must know goes on the visual, briefly (a component's own `note` field, say). |
| `goodFor`, `example` | When the AI should use it, and a valid state to copy. The example is also what the gallery and the gates draw. |

## Live values: how lessons move components

Lessons define **values** (numbers with a range, which can have a slider and a
play button) and **formulas** over them. Any number in a component's state can
be written as `{"=": "formula"}`. The engine works those out before your view
sees the state, so **your view always receives plain numbers**:

- When a value glides (about 520ms) or plays, your view gets new state every
  frame. Render straight from it. Don't tween numbers yourself.
- When the learner drags something whose field is live as a bare value name
  (`{"=": "p"}`), call `ctx.change(patch)`. The engine writes the new number
  back to the value `p`, so sliders, readouts and text follow. **Only a bare
  value name writes back.** A field driven by a formula (`{"=": "2*p"}`) is
  overwritten by the formula on the next frame, so a drag on it goes nowhere.
  `ctx.writable(path)` tells you which is which: show a drag handle only where
  it's true. `ctx.isLive(path)` tells you whether a field follows a value at
  all (render it as it comes) or was set by a step (glide it).
- A field that's a whole count (items, nodes shown, steps done) will step
  between integers as a value glides or plays. Each step should land visibly
  (the benchmark feeling), not pop.

How values move, precisely (`workspace/src/runtime/motion.ts`):

- **A glide** (a `set` in a step change, a reveal or an answer's `shows`)
  eases over 520ms. **A value with `play`** moves at its play speed
  instead, linearly, capped at 6 seconds, so a reveal "plays out" the motion.
- **Moving values land only on their `step`.** A played value with step 1
  jumps from 0 to 1 to 2: right for counts, wrong for a position. Anything that
  should travel smoothly needs a fine step (e.g. 0.01). Say so in your field's
  description.
- **Formulas can test.** `==`, `!=`, `<`, `>`, `and`, `or`, `not` give 1 or 0,
  so an on/off field can follow a value: `{"=": "state == 2"}`. That's how a
  number picks among things (which box is lit). Indexing a list of words by a
  number (`labels[floor(at)]`) is up to your component.
- **To replay a motion,** a lesson sets the value back and then forward, in
  separate changes or steps. An overlay can't restart a motion that has already
  run.

What values can't do yet (don't work around them in shared code):

- **No wrapping.** A value clamps at its range ends, and a glide from 350 to 10
  goes the long way. An angle the learner turns round and round needs a
  generous range, or a component flag that turns the drag off.
- **No log scale.** Sliders are linear. For quantities that double (f-number,
  shutter, frequency), the lesson drives an exponent: `N = 1.4*2^(a/2)`. The
  field is then a formula, so it can't be dragged.
- **No glide from a component.** `ctx.change` sets a value at once. To move a
  value smoothly after a tap, animate it in the view (the shared `Glide`) and
  call `ctx.change` each frame, with the summary only on the last.
- **Components share values, not objects.** Two components showing one scene
  each get the fields, written as the same formulas.

## Arrays and identity

Updates replace a top-level field whole: adding one node means the AI resends
the whole `nodes` array. So **key every array element by an `id`** (with a
sensible default), never by its position, and match elements across updates
by id. Then things that stay move to their new place, new things arrive, and
removed things leave, instead of everything redrawing.

## Goals and readouts on your properties

Lesson values are the easiest thing to check (`"when": "t > 3"`). To check a
component's published property, a condition names it:
`{"component": "net", "property": "tokens.req.arrived", "op": "eq", "value": 1}`
(ops: `eq`, `ne`, `lt`, `lte`, `gt`, `gte`, `between` with `max`; numeric
`tolerance`). To steer or quote one, bind it to a lesson value:
`{"do": "bind", "binding": {"from": {"component": "net", "property": "tokens.req.hop"}, "to": {"value": "hop"}}}`.

- **Readouts and `{name}` in text quote lesson values only.** To show a
  property, bind it to a value. The value's `min`/`max` clamp what's bound,
  so its range must cover the property. Say this in your `teaching` tips.
- **A property published as `null` leaves a bound value empty:** readouts and
  `{name}` in text read "—" (so do formulas worked out from it) until the
  property has a number again. Goals on it are not met while it's empty. For
  "did it happen?", a 0/1 flag beside it (`landed` next to `landX`) is still
  the clearest thing to check.
- **Empty readouts read "—"**, never blank, NaN or 0. `fmt`/`short` from
  `@explore/kit-core` and `formatNumber` from the engine already do; text you
  format yourself (a unit helper, a `{}` in a label) must too.
- **A done goal doesn't freeze the visual**: the learner
  keeps exploring and the step stays done. Only a step's `locked` values, a
  checked estimate's guess, and a prediction or estimate still waiting hold
  anything. Show drag handles only
  where `ctx.writable(path)` is true, so they follow those holds; never keep
  your own "done" state.
- **Predict mode** (`predictable` on a property, `ctx.predict`) is barely used
  today. Build predict steps from lesson values and questions instead.

## Shared helpers (`@explore/kit-core`)

Use these instead of writing your own:

- Motion: `Glide` (from `@explore/kit-core/ui`), `land`, `drawIn`, `fadeIn`,
  `shrink`, `fadeOut`, `BEAT`, `reducedMotion`.
- Labels: `placeLabels(labels, obstacles, { previous })` picks a spot for each
  label among candidates from `around(box, w, h, gap)`, keeping off lines,
  dots, other labels and the frame, and preferring the spot it had last time
  so labels don't flip. `collide` has the geometry tests it uses.
- Controls: `Segmented`, `Toggle`, `Stepper`, `Slider` (from `@explore/kit-core/ui`).
- Honesty: there's no "about this model" note on screen (people found it
  long and confusing). For a simplification the learner must know about, give
  the component a short `note` field shown on the visual.

If a helper you need belongs here and doesn't exist, say so in the report
rather than adding it to `kits/core` yourself.

## The space you get

A component fills the visual panel by default. Its rough size, before
readouts and controls take their rows (about 50px each):

| Window | Panel |
|---|---|
| 880×620 (the usual) | 490 × 490 |
| 420×720 (narrow) | 315 × 520 |
| 1200×800 | 760 × 670 |

Design for 315px wide and about 300px tall as the tightest case.

## A view (`View.svelte`)

It receives `{ state, display, ctx }` (see `kits/core/src/context.ts`).

- Destructure `state` under another name: `let { state: s, display, ctx } = $props()`.
  A prop called `state` shadows Svelte's `$state` rune.
- Derive everything from `state`. Bindings, undo, reset and step changes can
  change it at any moment, by any amount.
- `ctx.change(patch)` while dragging; `ctx.change(patch, summary)` once when
  the gesture settles. The summary is what the AI reads, so write it for a
  person: "Dragged P to (0.6, 0.4); slope 1.2".
- `ctx.publish(values)` whenever checkable properties change. Publish `null`
  to clear one that no longer applies.
- `ctx.onAction(name, run)` for actions; resolve when the outcome is visible.
- `ctx.record(summary)` for learner actions that aren't state changes.
- Draw in on first appearance with `drawIn`, `fadeIn` and `land` from
  `@explore/kit-core`, offset by `ctx.enterDelay` and `BEAT`. After that, only
  new things draw in.
- Size to the box you're given (`bind:clientWidth`/`clientHeight`). Resizes
  follow at once, with no animation.
- Use the `--exa-*` tokens, `.num` for numbers and `.math` for math.

## Beats: parts a step can build in order

A step's `beats` play when it first opens: parts appear, draw, flow or
glow in order, and values count up. The window does the animating; a
component only says what its parts are and where they are drawn.

- In the spec, `beats: { parts(state), describe }`. `parts` returns each
  part's id and the verbs it takes (`appear`, `draw`, `flow`, `highlight`);
  `describe` is one short line for list_kits, under 220 characters.
  `appear` and `highlight` work on any whole component without this.
- In the view, put `data-part="<id>"` on the element that holds each part.
  A space-separated list works (`data-part="pump machine"`): a shape inside
  a group answers to both.
- Put it on a plain wrapper, not on an element with its own entrance
  animation or an inline `opacity`/`transform`: the beat animates that
  element, so the two would fight. A part's label and trail go inside the
  same tagged element (or carry the same id), so nothing of it shows early.
- Optional: a `data-halo` element inside a part is shown for `highlight`
  (else it gets a soft glow), and a `<path data-flow display="none">` along
  a line is what `flow` runs dots along: in accent, or in `--exa-flow` when
  the part sets it (a line coloured by `heat` sets ink, so its dots never
  read as "cold").
- Before its beat a part is hidden with `!important`, so late-mounting
  elements never flash; any element that mounts after its beat just shows.
- Check it: `node scripts/beats-film.mjs --lesson <file> [--dark]
  [--size 420x720] [--reduced]` films each step's beats at a slowed clock.
  Look at every frame: nothing before its beat, nothing stray.

## Honesty

Never let a component look like it demonstrates something it doesn't model.
If a topic needs a different model, it needs its own component or kit.

## Trying it

- Gallery: `http://localhost:1420/?view=gallery&kit=<id>` shows every
  component's example in the real renderer. Add `&kind=<kit.type>&state=<json>&display=<json>`
  for one component, and `&theme=dark` or `&theme=light`.
- Your lessons: `pnpm playtest --lesson kits/<id>/examples/x.json` plays one
  like a learner. Its filmstrips in `.playtest/` show how step changes look.
- A real agent: `node server/scripts/hub.mjs`, open the page it prints, then
  `node server/scripts/agent.mjs "a question your kit should help with"`.
