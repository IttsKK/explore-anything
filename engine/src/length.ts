import type { LessonStep, Option } from "@explore/protocol";

/**
 * How many lines a step runs past the steps panel in a standard window (880 × 620), beside the
 * visual: a rough count at that width against the room the panel has. Counted twice:
 * - as it opens: the text, the prompt and every option;
 * - once answered: the answers not chosen glide shut (workspace TaskView), so what's left is the
 *   pick, the right answer too when the pick was wrong, and the feedback box under them. For a
 *   prediction that box also holds "See what happens", then the right answer's feedback.
 * Calibrated against the window (scripts/playtest/layout.js measures the real thing).
 */
export function linesOver(step: LessonStep): { opened: number; answered: number } {
  const over = (height: number, slack = 0) => (height <= ROOM + slack ? 0 : Math.ceil((height - ROOM) / LINE));
  // Answered layouts are estimated a little less surely (the box's margins vary), so a few px of slack.
  return { opened: over(opened(step)), answered: Math.max(0, ...answered(step).map((h) => over(h, 8))) };
}

/** Lines of the longest note that fall below the window under this step's text and task. */
export function noteLinesOver(step: LessonStep): number {
  const note = Math.max(0, ...step.notes.map((n) => 34 + (n.tag ? 20 : 0) + lines(n.text, 40) * 20));
  const height = opened(step) + note;
  return !note || height <= ROOM ? 0 : Math.ceil((height - ROOM) / LINE);
}

const PER_LINE = 38;
const LINE = 22;
const ROOM = 430;

/** As shown: a live number is a few characters, not its expression; markup isn't drawn. */
const shown = (s: string) => s.replace(/\{[^{}]*\}/g, "000").replace(/\*/g, "");
const lines = (s: string, per = PER_LINE) => Math.max(1, Math.ceil(shown(s).length / per));
const option = (o: Option) => 14 + lines(o.label, 30) * 20;
/** The feedback box: its words at the feedback's size, its padding, and the gaps a done task adds. */
const box = (feedback: string | undefined, extra = 0) => (feedback ? 72 + lines(feedback, 40) * 20 : 0) + extra;
/** The step's title, its text and the task's header and prompt: what shows however it's answered. */
function top(step: LessonStep): number {
  const paragraphs = step.text.split(/\n\s*\n/);
  let height = LINE * 2 + paragraphs.reduce((h, p) => h + lines(p) * LINE + 12, 0);
  if (step.simplified) height += 8 + lines(`Simplified: ${step.simplified}`, 46) * 17;
  if (step.task) height += 30 + lines(step.task.prompt, 34) * LINE;
  return height;
}

function opened(step: LessonStep): number {
  const task = step.task;
  let height = top(step);
  if (task && (task.type === "choice" || task.type === "predict")) height += task.options.reduce((h, o) => h + option(o), 0);
  if (task?.type === "estimate") height += 42;
  return height;
}

/** The step's height once answered, for each way it can end. */
function answered(step: LessonStep): number[] {
  const task = step.task;
  if (!task) return [];
  // A met goal's box sits closer under the prompt; a checked estimate adds its result chips.
  if (task.type === "goal") return [top(step) + box(task.feedback, -24)];
  if (task.type === "estimate") return [top(step) + 58 + box(task.feedback)];
  const right = task.options.find((o) => o.correct);
  // A choice is done only once it's right, so only the right answer stays. A prediction is done
  // with any answer: a wrong one keeps the right answer under it, and room for the reveal's words.
  const picks = task.type === "choice" ? task.options.filter((o) => o.correct) : task.options;
  return picks.map((o) => {
    if (o.correct || !right) return top(step) + option(o) + box(o.feedback);
    const longer = Math.max(lines(o.feedback ?? "", 40), lines(right.feedback ?? "", 40));
    return top(step) + option(o) + option(right) + box(o.feedback || right.feedback ? "x".repeat(longer * 40) : undefined, 20);
  });
}
