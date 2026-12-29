import { evaluateCondition, formatNumber, learnerValues, sampleScopes, widestLive, type ScopeModel } from "@explore/engine";
import type { LessonStep, Scope, Stage, TaskState } from "@explore/protocol";
import type { Message } from "../runtime/message.ts";
import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
import { awaitingPrediction } from "../runtime/tasks.ts";

/** A line the slot could show, with every live number at its widest: laid out unseen so the slot never resizes. */
export interface Sizer {
  tag?: string;
  text: string;
}

/** Settings across everything the learner can move in this step, to find how wide live numbers get. */
export function samplesFor(step: LessonStep, stage: Stage, model: ScopeModel): Scope[] {
  return sampleScopes(model, learnerValues(step, stage));
}

/** `text` with each {expr} replaced by the widest it gets. */
export function atWidest(text: string, samples: Scope[], model: ScopeModel): string {
  const widest = widestLive(text, samples, model);
  return text.replace(/\{([^{}]+)\}/g, (_, expr: string) => widest[expr.trim()] ?? "");
}

const ANSWER_TAGS = ["Right", "Try again", "You got it", "Not quite", "Spot on", "Close"];

/**
 * Everything the slot under a step could say. Once a choice or prediction is answered (`state`),
 * only what that answer can still say: the slot fits the feedback shown, not the longest of every
 * answer's, as the answers not chosen glide shut around it (TaskView).
 */
export function slotSizers(step: LessonStep, samples: Scope[], model: ScopeModel, state?: TaskState): Sizer[] {
  const out: Sizer[] = step.notes.map((n) => ({ ...(n.tag ? { tag: n.tag } : {}), text: atWidest(n.text, samples, model) }));
  const task = step.task;
  if (task?.type === "goal") out.push({ tag: "Done", text: atWidest(task.feedback ?? "That's it.", samples, model) });
  const longestTag = ANSWER_TAGS.reduce((a, b) => (b.length > a.length ? b : a));
  if (task?.type === "choice" || task?.type === "predict") {
    const last = state?.done ? task.options[state.picked?.at(-1) ?? -1] : undefined;
    for (const o of last ? [last] : task.options) out.push({ tag: longestTag, text: atWidest(o.feedback ?? "That's right.", samples, model) });
    // After a wrong prediction, "See what happens" names the right answer before its feedback (tasks.ts).
    const right = task.options.find((o) => o.correct);
    if (task.type === "predict" && task.reveal?.length && right && !last?.correct) out.push({ tag: "What happens", text: atWidest(`**${right.label}.** ${right.feedback ?? ""}`, samples, model) });
  }
  if (task?.type === "estimate") {
    const d = model.values[task.guess];
    const widest = d ? [d.min, d.max, d.max - d.min].map((n) => formatNumber(n, d.format)).reduce((a, b) => (b.length > a.length ? b : a)) : "";
    out.push({ tag: longestTag, text: task.feedback ? atWidest(task.feedback, samples, model) : `Off by ${widest}.` });
  }
  return out;
}

/**
 * What the slot says now: an answer's feedback until the learner moves
 * something, then the first note that holds. Nothing while a prediction is open.
 * A met goal's feedback only while the picture still shows it met: moved on from
 * there, the goal stays done (the task says so), but "That's it" would describe a
 * picture that's gone, so the slot shows a note that holds, or nothing.
 */
export function slotNow(rt: WorkspaceRuntime, step: LessonStep): Message | Sizer | undefined {
  const message = step.task?.type === "goal" && !rt.goalHolds ? undefined : rt.message;
  const holding = () => step.notes.find((n) => !n.when || evaluateCondition(n.when, rt.values.get, rt.scope, rt.model));
  // "That's it" never stands in front of a note written for this very moment.
  const bare = step.task?.type === "goal" && !step.task.feedback && !!holding();
  if (message && !rt.touched && !bare) return message;
  if (awaitingPrediction(rt)) return undefined;
  const note = holding();
  if (note) return { ...(note.tag ? { tag: note.tag } : {}), ...(note.tone ? { tone: note.tone } : {}), text: note.text };
  return message;
}
