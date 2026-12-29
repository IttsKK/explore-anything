import type { ActivityEvent } from "./activity.ts";
import type { Binding } from "./binding.ts";
import type { Chapter, LessonStep, PlanEntry, TaskState } from "./lesson.ts";
import type { Scalar } from "./predicate.ts";
import type { Region } from "./region.ts";
import type { FormulaDef, ValueDef } from "./scope.ts";

export interface Item {
  id: string;
  /** "<kit>.<type>", e.g. "math.plot". */
  kind: string;
  region: Region;
  /** Validated state; fields listed in `live` hold their latest computed value. */
  state: Record<string, unknown>;
  display: Record<string, unknown>;
  /** State path → formula, for fields that follow lesson values. */
  live?: Record<string, string>;
}

/** Everything the visual shows at one step: rebuilt from the changes of every step up to it. */
export interface Stage {
  items: Item[];
  bindings: Binding[];
  values: Record<string, ValueDef>;
  formulas: Record<string, FormulaDef>;
}

/**
 * One window's lesson: a plan of steps, the steps written so far, where the
 * learner is, and what they've done. A short explanation is a one-step lesson.
 */
export interface Workspace {
  id: string;
  title: string;
  /**
   * A figure set rather than a lesson: each planned step is a figure (its title the
   * tab, its text the caption under it), with no tasks and no Continue.
   */
  figures?: boolean;
  /** The subject it belongs to ("Supply and demand"), shared by lessons on it, so home can group them. */
  topic?: string;
  createdAt: string;
  updatedAt: string;
  plan: PlanEntry[];
  /** The plan's chapters, in order; each plan entry names its own. Missing in lessons saved before chapters. */
  chapters?: Chapter[];
  /** Written steps by id; planned steps without content are still being written. */
  steps: Record<string, LessonStep>;
  /** The step the learner is on. */
  at: string;
  /** Progress on each step's task, by step id. */
  tasks: Record<string, TaskState>;
  /** The revision of each step the learner has had on screen, by step id: a later rewrite shows as "Updated". */
  viewed?: Record<string, number>;
  activity: ActivityEvent[];
  /** Activity with seq greater than this has not been read by the AI yet. */
  readCursor: number;
  /** Values when the AI last read ("p", "chart.points.P.x"), so it can be told what changed. */
  lastSeen: Record<string, Scalar>;
}

/** A saved lesson as home and find_lessons list it: enough to show, group and reopen it. */
export interface LessonSummary {
  id: string;
  title: string;
  topic?: string;
  figures?: boolean;
  createdAt: string;
  updatedAt: string;
  /** Planned steps (figures in a figure set). */
  steps: number;
  /** Steps written so far. */
  written: number;
  /** Steps with a task the learner finished. */
  done: number;
  /** Steps that have a task. */
  tasks: number;
  /** 1-based position of the step the learner is on. */
  at: number;
  /** The last thing the learner did, if anything. */
  lastActive?: string;
  /** The learner finished its last chapter. */
  finished: boolean;
  /** Never started, or left within a couple of minutes. */
  quick: boolean;
  /** Chapter titles, in order. */
  chapters: string[];
  /** Step titles, in order (for search). */
  outline: string[];
}
