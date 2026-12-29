import { z } from "zod";
import { Beats, type Beat } from "./beat.ts";
import { Change, Overlay } from "./change.ts";
import { Condition } from "./predicate.ts";
import { Name, NumberFormat } from "./scope.ts";

/**
 * Text the learner reads in a step. Plain sentences; **bold** for emphasis;
 * {name} or {expression} quotes a lesson value live, formatted as it's defined.
 */
const Words = (max: number) => z.string().min(1).max(max);

export const Tone = z.enum(["accent", "ink", "ok", "warn"]);
export type Tone = z.infer<typeof Tone>;

export const Readout = z.object({
  label: z.string().min(1).max(24),
  of: z.string().min(1).max(200).describe("A lesson value, formula or expression, e.g. 'qd' or 'abs(qs - qd)'"),
  format: NumberFormat.optional().describe("Defaults to the named value's own format"),
  tone: Tone.optional(),
});
export type Readout = z.infer<typeof Readout>;

/** A live remark under the step. The first note whose condition holds is shown; one without a condition always holds. */
export const Note = z.object({
  when: Condition.optional(),
  tag: z.string().max(24).optional().describe("A short heading, e.g. 'Shortage'"),
  tone: z.enum(["ok", "warn"]).optional(),
  text: Words(220),
});
export type Note = z.infer<typeof Note>;

export const Option = z.object({
  label: Words(80).describe("Short; math in plain text, e.g. 'x = 0'"),
  correct: z.boolean().default(false),
  feedback: Words(220).optional().describe("Why it's right or not; shown when picked"),
  shows: z.array(Overlay).max(6).optional().describe("What this answer would mean, shown on the visual when picked"),
});
export type Option = z.infer<typeof Option>;

const Prompt = Words(160);

/** Pick the right answer; wrong picks can be tried again. */
export const ChoiceTask = z.object({ type: z.literal("choice"), prompt: Prompt, options: z.array(Option).min(2).max(5) });

/** Commit to a guess before seeing; the controls wait until they answer, then `reveal` shows what really happens. */
export const PredictTask = z.object({
  type: z.literal("predict"),
  prompt: Prompt,
  options: z.array(Option).min(2).max(4),
  reveal: z.array(Overlay).max(6).optional(),
});

/** Work the controls until something is true. */
export const GoalTask = z
  .object({
    type: z.literal("goal"),
    prompt: Prompt,
    reach: z
      .object({
        of: z.string().min(1).max(200).describe("What to steer, e.g. 'qs - qd'"),
        to: z.number(),
        within: z.number().positive().describe("Close enough; passing straight over the target counts too"),
      })
      .optional(),
    when: Condition.optional().describe("Use instead of reach for anything else, e.g. 'p > 5 and s == 0'"),
    snap: z.record(Name, z.union([z.number(), z.string()])).optional().describe("Values to settle on after manual input meets the goal. Playback continues without snapping, e.g. {p: 'eqP'}"),
    feedback: Words(220).optional().describe("Shown once met: what it shows and why it worked, the point of the step in a sentence"),
  })
  .refine((g) => (g.reach === undefined) !== (g.when === undefined), "A goal needs exactly one of 'reach' or 'when'");

/**
 * Guess a number before seeing it: the learner sets `guess` with its slider
 * (or by dragging what it's bound to) and checks; then `reveal` plays out what
 * really happens beside their guess.
 */
export const EstimateTask = z.object({
  type: z.literal("estimate"),
  prompt: Prompt,
  guess: Name.describe("The lesson value the learner sets as their guess; give it a control"),
  answer: z.string().min(1).max(200).describe("The true value, as an expression, e.g. 'v^2 * sin(2*a) / g'"),
  within: z.number().positive().describe("How close counts as right"),
  reveal: z.array(Overlay).max(6).optional().describe("Shown after they check, e.g. {do:'set', values:{t:'flight'}} to run the motion to its end"),
  feedback: Words(220).optional().describe("Shown after they check, beside how close they were"),
});

export const Task = z.union([ChoiceTask, PredictTask, GoalTask, EstimateTask]);
export type Task = z.infer<typeof Task>;
export type EstimateTask = z.infer<typeof EstimateTask>;
export type ChoiceTask = z.infer<typeof ChoiceTask>;
export type PredictTask = z.infer<typeof PredictTask>;
export type GoalTask = z.infer<typeof GoalTask>;

/** What the AI writes for one step. */
export const StepInput = z.object({
  run: Name.optional().describe("Fresh trial: reset this played value to its minimum after applying changes and give the learner Play. Use a new step per condition."),
  revise: z.boolean().optional().describe("On a rewrite, keep omitted fields. Supplied fields replace whole fields, including changes."),
  title: Words(60).optional().describe("Defaults to the title in the plan"),
  text: Words(420).describe("One or two short paragraphs. {name} quotes a value live; **bold** the new term"),
  simplified: Words(160).optional().describe("What the picture leaves out, in a few words, shown small"),
  task: Task.optional(),
  notes: z.array(Note).max(4).optional(),
  controls: z.array(Name).max(3).optional().describe("Values the learner gets a slider for in this step"),
  locked: z
    .array(Name)
    .max(3)
    .optional()
    .describe("Values shown with their control but locked this step (ISO fixed while they balance aperture and shutter)"),
  readouts: z.array(Readout).max(4).optional(),
  changes: z.array(Change).max(16).optional().describe("How the visual changes when this step starts"),
  beats: Beats.optional().describe('Optional: the order the picture builds in when the step opens, 2–5 s in all, e.g. [{"do": "appear", "target": "boiler"}, {"do": "draw", "target": "supply"}, {"do": "count", "target": "tR", "from": 20}]. Each runs after the one before'),
});
export type StepInput = z.infer<typeof StepInput>;
/** A step as written, before defaults are filled in. */
export type StepDraft = z.input<typeof StepInput>;

export interface LessonStep {
  id: string;
  title: string;
  text: string;
  /** What the picture leaves out, said small under the words. */
  simplified?: string;
  task?: Task;
  notes: Note[];
  controls: string[];
  /** Shown with a control, but held this step. Missing in steps saved before it existed. */
  locked?: string[];
  readouts: Readout[];
  changes: Change[];
  /** Played when the step opens for the first time; going back shows the end. */
  beats?: Beat[];
  /** Times it was rewritten after it was first written; shown as "Updated". */
  revision: number;
}

/** A step in the plan; its content arrives separately. */
export interface PlanEntry {
  id: string;
  title: string;
  /** Added after the lesson began, e.g. for a follow-up question. */
  added?: boolean;
  /** The chapter it belongs to (see Workspace.chapters); lessons from before chapters have none. */
  chapter?: string;
}

/** A run of steps with a title of its own: a lesson starts with one, and going deeper adds another. */
export interface Chapter {
  /** Agent-authored practice chapters need an application task. */
  practice?: boolean;
  id: string;
  title: string;
  /**
   * The visual starts empty at this chapter instead of carrying on from the one
   * before. Only lessons combined by an earlier Explore Anything have it (combining was
   * removed): kept so those still draw each chapter as they did.
   */
  fresh?: boolean;
  /**
   * Added before or between other chapters (add_chapter's position): a side
   * trip. Its visual starts from the main chapters before it, and the chapters
   * after it carry on as if it weren't there.
   */
  aside?: boolean;
  /** The step the learner was on when this chapter was added: finishing it takes them back there. */
  from?: string;
}

export interface TaskState {
  done: boolean;
  attempts: number;
  /** Option indices picked, in order (choice and predict). */
  picked?: number[];
  /** The learner's guess and the true value, once checked (estimate). */
  guess?: number;
  answer?: number;
  /** The step revision this progress belongs to. */
  revision: number;
}
