# Kit spec: <name>

Copy this to `kits/<id>/SPEC.md` and fill it in before writing any code. The
spec is the contract the builder works to and the reviewer checks against.
Aim for 200–350 lines: decisions, not essays. If a section is hard to fill in,
the kit isn't understood well enough to build yet.

## 1. Why this kit exists

One paragraph. Which topics can the AI not teach well today without it, and
why can't an existing kit (math, diagram, flow, sketch, physics, space…) be
stretched to cover them? A kit is only justified by **new visuals or new
logic**. Topics that just need good teaching instructions belong in a guide,
not a kit.

## 2. Topics it unlocks

At least eight concrete questions a person might ask, from different subjects,
that this kit makes teachable. For example: "When I go to a website, what
actually happens?" or "Why does a wider aperture blur the background?"

## 3. The memorable moment, as a storyboard

The one thing people would describe to a friend. Say what the learner does and
what they see happen, in a sentence or two. Everything else serves this.

Then the storyboard, which is reviewed before anything is built:

- **3–4 frames**, each: what's on screen, the one thing the learner touches,
  and what answers back, as mockups on the concept page
  `kits/<id>/idea/index.html` (static SVG/HTML in our style).
- **Everything on screen**, each with the one sentence that explains it. If
  it can't be explained in a sentence, cut it.
- **What will confuse a first-timer**, and what the design does about each.
- **Rich or simple:** rich kits get the most care here, because
  the concept is the cheap place to change them.
- **What the AI must turn on.** If the moment needs a display option or a
  particular drag (a path drawn ahead, `drag: launch`), say which, and put
  that advice in the field's describe so the AI finds it.

## 4. Components

For each component (aim for 1–3; fewer, more general ones are better):

- **Kind:** `<kit>.<type>`
- **Draws:** what's on screen.
- **State, sketched:** the main fields, with defaults. The AI should get
  something good from three or four fields.
- **Live:** which fields are meant to follow lesson values (`{"=": "x"}`), and
  how each one animates when it changes (glides, steps with a landing,
  morphs…).
- **Learner can:** drag, click or type what, and what it changes.
- **Publishes:** properties goals and readouts can check.
- **Honesty:** for anything simulated or approximated, what it models, what it
  assumes and what it can't show.
- **Budget:** if it simulates or renders heavily, the time per frame it must
  stay under while a value glides (aim for 4 ms at 880×620). Measure it with
  `await exa.glide({name: to})` in the page, not `exa.setValue`, which jumps.

## 5. Example lessons (the acceptance tests)

Two or three lessons, covering different topics from section 2. In the spec,
sketch each one: its values, its steps, and what moves between them. The JSON
goes in `kits/<id>/examples/` during the build. Between them they must:

- use every component;
- include a predict or estimate step where a wrong answer shows its
  consequence on the visual;
- include a change between steps where something visibly moves (not a swap);
- hit the memorable moment.

They're replayed by the play-tester at two window sizes, in light and dark.

## 6. Edge cases

List the ones specific to this kit: empty or huge inputs, values at extremes,
degenerate geometry, long labels, many items, a tiny window. Each one becomes
a test (unit or play-test).

## 7. Not in scope, and build order

What this kit deliberately doesn't do, so the builder doesn't drift. Then the
build order: which component (and which example lesson) comes first, so if
time runs short the kit ships fewer things done well, not everything rough.
Design against the panel sizes in contract.md ("The space you get"),
315px wide being the tightest.

## 8. Library

What proven library it builds on (layout, physics, geometry, audio…), and why
that one. We don't hand-roll what a good library already does well; we restyle
it to our look.

## 9. Open questions and shared changes

Anything the maintainers must decide (a look, a convention, a break from these docs)
and anything that needs a change outside `kits/<id>/` (the engine, kit-core,
the protocol). Say what you'd do and what you'll do meanwhile. The build
doesn't depend on an answer it hasn't had.
