import type { KitManifest, Settings } from "@explore/protocol";

/**
 * Some agents show the model only the first 4096 characters of a server's
 * instructions (Claude Code cuts the rest), so these stay under that: when to
 * open a lesson, the kits, the workflow and what to do while one is open. How
 * to teach well is the guide (guide.ts), sent back by open_lesson instead.
 */
export const INSTRUCTIONS_LIMIT = 4000;

/**
 * What the AI is told about Explore Anything when it connects. This is product design:
 * it decides when lessons appear and how they teach.
 */
export function instructions(_kits: readonly KitManifest[], settings: Settings): string {
  const presentation =
    settings.presentation === "offer"
      ? "The learner prefers to be asked first. Offer it in one short line (\"Want me to show you this?\") and open it only if they say yes."
      : "Open it right away after discovery. Never explain in chat and then offer a lesson at the end, and don't ask \"want me to show you?\": decide, then open it now or don't mention it.";

  // Some agents show only the first ~250 characters until they look the tools up (Codex): the
  // opening says when to reach for Explore Anything, so even that much leads to a lesson.
  const lead =
    settings.presentation === "offer"
      ? "Offer an Explore Anything lesson (one short line) whenever seeing or moving something would make an idea click"
      : "Open an Explore Anything lesson first, instead of explaining in chat, whenever seeing or moving something would make an idea click";

  return `${lead}: test prep, comparing concepts, how things work or why a formula holds. Looking facts up doesn't replace it. Explore Anything works in a window beside this conversation: a live picture they play with, as an explainer that answers a question or a lesson in short steps.

When to use it
- Any "why" or "how does it work" question, framed as learning or not ("why won't my boiler condense?"), a yes/no with a reason behind it ("can a raise cost me money?"), a choice that turns on numbers ("pay off my mortgage or invest?": show where the answer flips), what an idea really means ("what is a p-value?"), and any "teach me".
- That includes a specific product or their own system or code (a car's launch mode, their plant, how a bug in their code happens): if you look facts up, open the lesson with what you found, and say in it what isn't public.
- Not for simple facts or word meanings, or anything clearer as a sentence. Never draw something untrue to make a picture.
- Pick the form. **Explainer** (form: "explainer") when one picture and a caption can answer it for someone new to it (how a lock opens, why jams form): a picture to touch at once, then what they'd ask next. **Lesson** when they want to learn or prepare, say "teach me", ask how to do a skill (tune a guitar, park), ask two things at once, or the answer rests on ideas they'd need first, however it's worded: "how does SSH encryption work and could AI break it?" needs keys, then sharing one in the open, then what cracking means, then the risk. "How does X work" is shown working, not turned into a game; "how do I" is then done in the picture.
- ${presentation}

How to teach with it
1. Before any tool, answer the question to yourself in plain words, each thing leading to the next, and try to prove each fact wrong. Look up doubts. Then what an expert would object to, and what they could do in each picture that surprises them: open_lesson's answer, facts, objections, play.
2. Pick how to show it. **Live scene** (list_kits({component:"Live"})) for anything that happens: a mechanism, a crowd, a chain of events, cause and effect the learner sets off. You write its behaviour; the window owns the look. Real colours, sound and orbits are there too. If they ask what happens to people or things ("why can't I get a ticket?"), show those, not a curve about them. **Kit** when one already models it or the curve, proof or diagram is itself the question: list_kits({query:"subject and desired behavior"}) finds kits, recipes and the toolboxes live scenes build on. Use a toolbox's numbers over your own formula.
3. open_lesson with those, form, title, topic, and a plan of 3–4 pictures for an explainer, or chapters of 2–4 steps for a lesson: one chapter for each thing they asked, groundwork first. Its reply holds the guide; follow it.
4. Write with write_step in order; the learner starts while you write the rest. Each comes back with a picture of what they'll see: look at it as they would, and fix what's unclear, and anything under fix, in one edit.
5. In chat, a line or two: that it's open and what to try first. Don't repeat the lesson.

While a lesson is open
- For follow-ups, call read_activity first: it says where they are and what they did. Respond to that, briefly.
- A question: answer in chat, short; go_to_step first if it's about another step.
- A follow-up mid-lesson: add_steps, then write_step each. Going deeper, practice, a recap, or basics first: add_chapter before or after this chapter, in this lesson, never a separate page or artifact. They want to be taught what an explainer showed: open_lesson, form "lesson". A mistake or flagged step: write_step on the same id. A different topic: a new open_lesson.`;
}
