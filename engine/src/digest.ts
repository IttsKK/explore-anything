import type { Scalar, Task, Workspace } from "@explore/protocol";
import { taskState } from "./tasks.ts";
import { chapterOf, chaptersOf, stepNumber } from "./workspace.ts";

export interface Change {
  from: Scalar;
  to: Scalar;
}

export interface TaskDigest {
  step: string;
  type: Task["type"];
  prompt: string;
  done: boolean;
  attempts: number;
  /** Options picked, in order. */
  picked?: string[];
  /** An estimate's guess and the true value. */
  guess?: number;
  answer?: number;
}

/** What the AI reads between messages: where the learner is, what they changed and how they got there. */
export interface Digest {
  workspace: string;
  title: string;
  /** A figure set: each step is a figure the learner switches to with tabs. */
  figures?: true;
  at: { step: string; number: number; of: number; title: string; done: boolean; chapter?: string };
  /** Every planned step, to go back to (go_to_step) or build after; with its chapter once there's more than one. */
  plan: { id: string; title: string; chapter?: string }[];
  /** Planned steps not written yet. */
  unwritten: string[];
  /** Net change per value since the AI last read: "p" for lesson values, "chart.points.P.x" for components. */
  changes: Record<string, Change>;
  tasks: TaskDigest[];
  events: string[];
}

const same = (a: Scalar | undefined, b: Scalar) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : a === b);
const tidy = (v: Scalar): Scalar => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v);

/** Summarises everything since the AI last read, and advances the read markers. */
export function digest(ws: Workspace, values: Record<string, Scalar>): { digest: Digest; workspace: Workspace } {
  const changes: Record<string, Change> = {};
  for (const [key, now] of Object.entries(values)) {
    const before = ws.lastSeen[key];
    // Values with no "before" were set up by the AI, not changed by the learner.
    if (before !== undefined && !same(before, now)) changes[key] = { from: tidy(before), to: tidy(now) };
  }
  const fresh = ws.activity.filter((e) => e.seq > ws.readCursor);
  const touched = new Set([...fresh.map((e) => e.target), ws.at]);
  const tasks = ws.plan
    .map((p) => ws.steps[p.id])
    .filter((s) => s?.task && touched.has(s.id))
    .map((s): TaskDigest => {
      const task = s!.task!;
      const state = taskState(ws, s!.id);
      const picked = task.type === "choice" || task.type === "predict" ? state.picked?.map((i) => task.options[i]?.label ?? `#${i}`) : undefined;
      const estimate = state.guess !== undefined ? { guess: state.guess, answer: state.answer } : {};
      return { step: s!.id, type: task.type, prompt: task.prompt, done: state.done, attempts: state.attempts, ...(picked?.length ? { picked } : {}), ...estimate };
    });
  const at = ws.steps[ws.at];
  const chaptered = chaptersOf(ws).length > 1;
  const digestOut: Digest = {
    workspace: ws.id,
    title: ws.title,
    ...(ws.figures ? { figures: true as const } : {}),
    at: { step: ws.at, number: stepNumber(ws, ws.at), of: ws.plan.length, title: at?.title ?? "", done: taskState(ws, ws.at).done, ...(chaptered ? { chapter: chapterOf(ws, ws.at).title } : {}) },
    plan: ws.plan.map((p) => ({ id: p.id, title: p.title, ...(chaptered ? { chapter: chapterOf(ws, p.id).title } : {}) })),
    unwritten: ws.plan.filter((p) => !ws.steps[p.id]).map((p) => p.id),
    changes,
    tasks,
    events: fresh.map((e) => e.summary),
  };
  const next: Workspace = { ...ws, readCursor: ws.activity.at(-1)?.seq ?? ws.readCursor, lastSeen: { ...values } };
  return { digest: digestOut, workspace: next };
}
