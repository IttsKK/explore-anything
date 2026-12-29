import type { LessonStep, Workspace } from "@explore/protocol";
import { invalid } from "./failure.ts";
import type { StepCheck } from "./quality.ts";

/**
 * Figures: the AI explains with a picture, or a few, rather than a lesson. Each
 * planned step is a figure: its title is the tab, its text the caption under it.
 * No tasks, no Continue; the learner moves the figure's controls and switches tabs.
 */

/** A figure set holds this many figures at most; more is a lesson. */
export const MAX_FIGURES = 6;
/** Shown characters past which a caption is warned about, and refused. */
export const CAPTION_WARN = 320;
export const CAPTION_REFUSE = 380;

export const isFigures = (ws: Workspace): boolean => ws.figures === true;

/** A caption as the learner reads it: a live number is a few characters, markup isn't drawn. */
export const shownLength = (text: string): number => text.replace(/\{[^{}]*\}/g, "000").replace(/\*/g, "").replace(/\s+/g, " ").trim().length;

/** Sentences in a caption, roughly: ends of sentences, not decimal points or "e.g.". */
const sentences = (text: string): number => (text.replace(/\{[^{}]*\}/g, "0").match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [text]).filter((s) => s.trim().length > 3).length;

/** What a figure must and should be, beyond what every step is checked for. */
export function checkFigure(step: LessonStep): StepCheck {
  const issues: string[] = [];
  const warnings: string[] = [];
  if (step.task) issues.push("task: figures don't take tasks; the learner looks, moves the controls and switches tabs. For a lesson with predictions, goals and questions, open_lesson without figures.");
  const length = shownLength(step.text);
  if (length > CAPTION_REFUSE) issues.push(`text: the caption is about ${length} characters; it sits under the figure and must stay two to four short sentences (under ${CAPTION_WARN}). Put the detail on the figure, as notes on its parts.`);
  else if (length > CAPTION_WARN) warnings.push(`text: the caption is about ${length} characters. Keep it under ${CAPTION_WARN}: two to four short sentences, with the detail on the figure.`);
  if (step.text.split(/\n\s*\n/).filter((p) => p.trim()).length > 1) warnings.push("text: a caption is one paragraph. Drop the blank line.");
  else if (length <= CAPTION_REFUSE && sentences(step.text) > 4) warnings.push(`text: the caption has ${sentences(step.text)} sentences. Keep it to four; the figure carries the rest.`);
  return { issues, warnings };
}

/** A figure set is planned as 1–6 figures. */
export function assertFigurePlan(count: number): void {
  if (count > MAX_FIGURES) throw invalid(`A figure set holds at most ${MAX_FIGURES} figures (this would have ${count}). For more, teach it as a lesson: open_lesson without figures.`);
}

/** Chapters are for lessons. */
export function assertNotFigures(ws: Workspace, what: string): void {
  if (isFigures(ws)) throw invalid(`${what} is for lessons; this window holds figures. To add a figure, use add_steps; to teach it as a lesson, open_lesson without figures.`);
}
