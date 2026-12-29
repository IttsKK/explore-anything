import type { LessonSummary, Workspace } from "@explore/protocol";
import { fromDocument } from "../document.ts";
import { chaptersOf } from "../workspace.ts";

/** A lesson left within this long of opening it was only a quick look. */
export const QUICK_LOOK_MS = 2 * 60_000;

/**
 * A saved document as a lesson, or nothing: files from before lessons (format 1),
 * from a newer Explore Anything, or that aren't ours are skipped rather than failing the list.
 */
export function readLesson(raw: unknown): Workspace | undefined {
  try {
    const ws = fromDocument(raw);
    return Array.isArray(ws.plan) && ws.steps && typeof ws.id === "string" ? ws : undefined;
  } catch {
    return undefined;
  }
}

const time = (iso: string | undefined) => (iso ? Date.parse(iso) : NaN);

export function summarize(ws: Workspace): LessonSummary {
  const written = ws.plan.filter((p) => p.id in ws.steps);
  const withTask = written.filter((p) => ws.steps[p.id]!.task);
  const done = withTask.filter((p) => ws.tasks[p.id]?.done).length;
  const chapters = chaptersOf(ws);
  const activity = ws.activity ?? [];
  const lastActive = activity.at(-1)?.at;
  const finished = activity.some((e) => e.kind === "finished" && e.target === chapters.at(-1)!.id);
  // Never started, or left within a couple of minutes of opening it. Activity from before the lesson was
  // made (a lesson an earlier Explore Anything combined from others carries theirs) isn't a quick look either.
  const spent = time(lastActive) - time(ws.createdAt);
  const quick = !lastActive || (spent >= 0 && spent < QUICK_LOOK_MS);
  return {
    id: ws.id,
    title: ws.title,
    ...(ws.topic ? { topic: ws.topic } : {}),
    ...(ws.figures ? { figures: true } : {}),
    createdAt: ws.createdAt,
    updatedAt: ws.updatedAt,
    steps: ws.plan.length,
    written: written.length,
    done,
    tasks: withTask.length,
    at: Math.max(1, ws.plan.findIndex((p) => p.id === ws.at) + 1),
    ...(lastActive ? { lastActive } : {}),
    finished,
    quick,
    chapters: chapters.map((c) => c.title),
    outline: ws.plan.map((p) => p.title),
  };
}

/**
 * Every saved lesson worth listing, most recent first. Lessons with no step
 * written have nothing to reopen, so they're left out (not deleted).
 */
export function summarizeAll(documents: readonly unknown[]): LessonSummary[] {
  return documents
    .map(readLesson)
    .filter((ws): ws is Workspace => ws !== undefined)
    .map(summarize)
    .filter((s) => s.written > 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Where the learner got to, in a few words: "Step 3 of 8", "Finished", "4 figures". */
export function progressOf(s: LessonSummary): string {
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  if (s.figures) return n(s.steps, "figure");
  if (s.finished) return `Finished · ${n(s.steps, "step")}`;
  if (!s.lastActive) return `Not started · ${n(s.steps, "step")}`;
  return `Step ${s.at} of ${s.steps}`;
}
