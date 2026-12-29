# Kit spec: Live scenes

## 1. Why this kit exists

Some questions are only answered by something the learner sets off and watches
play out: brake one car and see the jam form, spend $100 and follow it. The
other kits draw a state they were given. They have no memory, so a lesson about
cause and effect fell back to a graph or a scripted animation.

In a blind comparison on five questions, pages an agent wrote from scratch beat
the kit lessons on all five. They also cost about twice the code, each had its
own look, and one stated a false number. This kit keeps what was good about
them. **The agent writes what happens; Explore Anything owns how it looks, how it moves and
the hard maths.**

## 2. Topics it unlocks

1. "Why does a traffic jam form when nobody crashes?"
2. "What happens to my $100 after I spend it?"
3. "Why do some rumors spread everywhere while others die out?"
4. "Why can't I get a $30 ticket I can afford?"
5. "Why doesn't the space station fall?"
6. "Why does a vaccine protect people who didn't get it?"
7. "Why is the other queue always faster?"
8. "How do fireflies end up flashing together?"

## 3. The memorable moment

You tap one car's brakes. It drives on. Behind it the slowdown grows, car by
car, until something stops completely, though nobody did anything wrong.

What the AI must do for that: draw the actual things, give each its own rule,
and let the learner cause the event. The guide (`list_kits({component:"Live"})`)
says so.

## 4. Components

### `scene.live`

- **Draws:** whatever its code draws with Explore Anything's parts, on a 500×400 picture.
- **State:** `code`, `params` (lesson values it reads), `ranges`. Agents never
  write these by hand: `write_step`'s `live` field takes `code`, `vary` and
  `measure`, and wires the rest.
- **Live:** `exa.on(name, fn)` runs when a slider or a later step changes a value.
- **Learner can:** press its buttons, click or drag its parts, move its sliders.
- **Publishes:** every number it reports with `exa.out`.
- **Honesty:** it models whatever its rules say, so the step's text states the
  simplifications. The check returns what it says on screen for the author to
  doubt, and `exa.probe` lets the author test a claim before teaching it.
- **Budget:** 9 ms of work a frame, or the check warns.

### Toolboxes

`Live.plot` (graphs in our style), `Live.orbit` (tested gravity), `Live.sound`
(notes and tones) and `Live.fluid` (air, water, smoke, heat and ink). A toolbox
owns something that is hard to get right and is the same in every lesson. New
rich subjects (a cube, a circuit, a neural net) should arrive as toolboxes:
found by `list_kits`, loaded only when asked for.

`Live.fluid` is a real, small flow solver (`runtime/flow.js`) with its painting
beside it (`runtime/fluid.js`). A body blocks the flow with the outline that's
drawn, so the picture and the physics can't disagree. Lift, stall, wakes,
curving balls and rising heat come out of the flow and aren't scripted. It is a
2D slice at toy scale, and lessons say so. It is painted on a canvas under the
picture, so the check asks it what it shows (`layers` in `runtime/core.js`).
About 4 ms a frame; a slower computer gets larger cells, not a stutter.

### The sandbox

The code runs in an iframe with scripts only: no window, storage, app commands
or network. Loops are guarded, so one that never ends stops with a message.

### The check

Before the learner sees a step, the window runs its scene out of sight: as it
opens, with each slider at both ends, and after each button.

| Reply | Means |
|---|---|
| `errors` | It breaks. The step is refused. |
| `fix` | The learner would trip: a button the text names isn't there, words overlap or run off, a share shown as 0%. |
| `warnings` | Worth a look: a small drawing, a label something keeps covering. |
| `said` | What it says on screen, for the author to check. |

### Questions

A question about what will happen uses the `predict` task. The scene's buttons
wait for the answer (`ctx.waiting`). Until the learner taps one, the picture
stays plain; `exa.guess` then draws that answer alone, as one faint dashed path.
The reveal happens to the real object, never to a ghost beside it. The check
runs every answer and the reveal first.

## 5. Example lessons

`spending-loop` (steps that move one scene on), `why-astronauts-float` (the
orbit toolbox, then a second picture) and `ticket-lottery` (one picture). All
three were written by an agent; the first two were then trimmed to one task
each.

## 6. Edge cases

An endless loop, a typo, NaN at one end of a slider, a mistake behind a button,
nothing drawn, a slider that does nothing, a frame not laid out yet, a scene
that tries to reach out. `scripts/live-check.mjs` runs each one in the real
window.

## 7. Not in scope

HTML, CSS, imports, images, sound and 3D. Colours other than ours. Anything
another kit already draws well: a formula's graph belongs to `math`, an engine
to its own kit.

## 8. Library

None. The parts are plain SVG so a scene has nothing to download, and works in
the sandbox. `@babel/parser` (server) finds the loops to guard.

## 9. Known gaps

- Going back a step doesn't rewind the scene: it carries on with that step's values.
- The check sees layout, wording and crashes. It can't tell whether a rule is
  true. The author has to, with `said` and `exa.probe`.
