---
name: explore-anything
description: Show, don't just tell. Use for any "why" or "how does it work" question and any "teach me", in any subject (why prices rise in a shortage, how lock picking works, whether a raise can cost money, why a formula is true), even when the user didn't ask to learn. Opens an Explore Anything lesson, a live picture they play with, in a window beside the chat. Open it first, before explaining; never answer in chat and then offer one. Not for simple facts, definitions or tasks.
---

# Explore Anything

The `explore-anything` MCP server opens a lesson window beside this conversation: a live visual the learner can move, with short steps beside it that explain, ask them to predict, set goals and check understanding.

## When
- An idea would click by seeing and doing it: how something works, why a formula holds, how a quantity grows, what a parameter does. This includes questions not framed as learning ("how many handshakes if…", "why is the area…").
- Why a formula is true almost always has a picture. A sum is a staircase of rectangles; a count that grows with n is a curve or a pattern you can step through; anything over time is a simulation with a play button. Check `list_kits` before deciding nothing fits.
- Not for simple facts, definitions, or anything clearer as a sentence.

## Open it first, or not at all
- If a lesson would help, open it as the first thing in your reply, then keep chat to a line or two.
- Never explain in chat and then offer ("I can open an interactive lesson if you want"). Decide: open it now, or don't mention it.
- Only ask first if the server's instructions say the user prefers to be asked.

## How
1. Write the answer first, in two or three plain sentences: the actual "because". Then list the facts and numbers it rests on, and look up any you aren't sure of. Then list what an expert would object to. `open_lesson` asks for all three.
2. Pick how to show it. **Live scene** (`list_kits({component:"Live"})`) for anything that happens: a mechanism, a crowd, cause and effect the learner sets off. **Kit** when one already models it, or the curve, proof or diagram is itself the question: `list_kits({query:"subject and behaviour"})`.
3. `open_lesson` with a form, title, topic and plan. `form: "explainer"` when one picture answers it (then one or two that go further); `"lesson"` when they want to learn a skill or a topic. Its reply holds the guide; follow it. If it names a recent lesson, go back to that only if they asked to.
4. `write_step` for each step, in order. The learner starts while you write the rest. Explain first (a short walkthrough that plays by itself), then hand it over.
5. You get pictures back of what the learner will see. Look at them: does each thing look like what it is, would the pictures and captions alone answer the question, and is every fact right? Fix what isn't in one edit, then move on.

## While it's open
- A question: answer in chat, short. If it's about an earlier step, `go_to_step` there first, with `set` to put the visual on what you're explaining.
- A follow-up mid-lesson: `add_steps` after the step they're on, then `write_step` each.
- They want it different ("use my camera", "skip the basics"): `add_chapter` with `position: "instead"`. It replaces their chapter and those after it, so what they turned down is gone.
- Keep going or go deeper after finishing: `add_chapter` with a title and its steps, then `write_step` each. It builds on the same visual.
- While a lesson is open, call `read_activity` before replying, and respond to what they did.
- A mistake or a flagged step: use `write_step` on the same id with `revise:true`, text and any changed fields. Keep the scene in place during wording fixes.
- Going back to an earlier lesson: `find_lessons`, then `open_lesson` with its `workspace`.
- They want to send it to someone: `share_lesson`, if you have that tool, gives a link that plays in any browser. They paste such a link: `open_lesson` with it as `workspace`.

## Keep it honest
- Simulations are simplified models; say so when it matters. If nothing can show an idea faithfully, explain it in chat instead.
