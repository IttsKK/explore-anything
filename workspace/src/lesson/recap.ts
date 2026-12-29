import { chapterOf, chapterPlan, chaptersOf, formatNumber, taskState } from "@explore/engine";
import type { Workspace } from "@explore/protocol";

/** One step of a finished chapter, as the recap shows it. */
export interface RecapLine {
  id: string;
  title: string;
  /** What the learner did, e.g. "Predicted: 10" or "Guessed 40 · answer 45". */
  detail?: string;
  /**
   * "done": read, answered or reached, however many tries it took (the end of a lesson
   * isn't a score). "open": a task left undone.
   */
  mark: "done" | "open";
}

export interface Recap {
  /** "Lesson complete" for a one-chapter lesson, otherwise "Chapter complete". With tasks left undone it only says where they are: "End of the lesson". */
  kicker: string;
  title: string;
  lines: RecapLine[];
  /** Every task was done. */
  complete: boolean;
  /** "4 steps · 1 skipped · 6 min". */
  meta: string;
}

/** What the learner worked out in the chapter they just finished. */
export function recapOf(ws: Workspace, format: (name: string) => string | undefined = () => undefined): Recap {
  const chapter = chapterOf(ws, ws.at);
  const chapters = chaptersOf(ws);
  const steps = chapterPlan(ws, chapter.id).filter((p) => p.id in ws.steps);
  const lines = steps.map((p): RecapLine => {
    const step = ws.steps[p.id]!;
    const task = step.task;
    const state = taskState(ws, p.id);
    const base = { id: p.id, title: step.title };
    if (!task) return { ...base, mark: "done" };
    if (!state.done) return { ...base, mark: "open" };
    // A goal's step title says what they did; the answer is worth keeping for the rest.
    if (task.type === "goal") return { ...base, mark: "done" };
    if (task.type === "estimate") {
      const fmt = (n: number | undefined, name: string) => (n === undefined ? "?" : formatNumber(n, format(name)));
      return { ...base, detail: `Your guess ${fmt(state.guess, task.guess)} · answer ${fmt(state.answer, task.answer)}`, mark: "done" };
    }
    return { ...base, detail: `Answer: ${task.options.find((o) => o.correct)?.label ?? ""}`, mark: "done" };
  });
  const skipped = lines.filter((l) => l.mark === "open").length;
  const count = `${lines.length} step${lines.length === 1 ? "" : "s"}${skipped ? ` · ${skipped} skipped` : ""}`;
  const time = spent(ws, new Set(steps.map((s) => s.id)));
  return {
    kicker: skipped ? `End of the ${chapters.length === 1 ? "lesson" : "chapter"}` : chapters.length === 1 ? "Lesson complete" : "Chapter complete",
    complete: !skipped,
    title: chapters.length === 1 ? ws.title : chapter.title,
    lines,
    meta: time ? `${count} · ${time}` : count,
  };
}

/** Time from the learner's first move in these steps to their last. */
function spent(ws: Workspace, steps: Set<string>): string | undefined {
  const times = ws.activity.filter((e) => e.target && steps.has(e.target)).map((e) => Date.parse(e.at));
  if (times.length < 2) return undefined;
  const minutes = Math.round((Math.max(...times) - Math.min(...times)) / 60_000);
  return minutes < 1 ? "under a minute" : `${minutes} min`;
}
