import { z } from "zod";
import { StepInput } from "./lesson.ts";

const WorkspaceRef = { workspace: z.string().describe("Workspace id from open_workspace") };
const Title = z.string().min(1).max(60);

/** A chapter as it's planned: its title and its step titles. */
export const PlannedChapter = z.object({ title: Title, steps: z.array(Title).min(1).max(8) });
export type PlannedChapter = z.infer<typeof PlannedChapter>;

/** Starts a lesson with its plan (step titles), or reopens a saved one. */
export const OpenWorkspace = z
  .object({
    op: z.literal("open_workspace"),
    practice: z.boolean().optional(),
    title: Title.optional(),
    plan: z.array(Title).min(1).max(12).optional(),
    /** Instead of plan: the lesson in chapters from the start, each with its own steps. */
    chapters: z.array(PlannedChapter).min(1).max(6).optional(),
    workspace: z.string().optional().describe("Reopen this saved workspace instead of starting a new one"),
    /** A figure set rather than a lesson: each planned step is a figure, shown one at a time under tabs. */
    figures: z.boolean().optional(),
    /** The subject it belongs to, shared by lessons on it ("Supply and demand"). */
    topic: z.string().min(1).max(40).optional(),
    session: z.string().optional(),
  })
  .refine((o) => o.workspace !== undefined || (o.title !== undefined && (o.plan !== undefined || o.chapters !== undefined)), "A new lesson needs a title and a plan");

/** Adds planned steps, after `after` (default: the step the learner is on). */
export const AddSteps = z.object({ op: z.literal("add_steps"), ...WorkspaceRef, titles: z.array(Title).min(1).max(6), after: z.string().optional() });

/** Where a new chapter goes, relative to the one the learner is in. */
export const ChapterPosition = z.enum(["before", "after", "end", "instead"]);
export type ChapterPosition = z.infer<typeof ChapterPosition>;

/** Starts a new chapter with its own plan (default: right after the learner's chapter); the window takes them there. */
export const AddChapter = z.object({ op: z.literal("add_chapter"), practice: z.boolean().optional(), ...WorkspaceRef, title: Title, steps: z.array(Title).min(1).max(8), position: ChapterPosition.optional() });

/** Takes the learner to a written step, optionally setting values there (they glide), e.g. to answer a question about it. */
export const GoToStep = z.object({
  op: z.literal("go_to_step"),
  ...WorkspaceRef,
  step: z.string(),
  set: z.record(z.string(), z.union([z.number(), z.string().min(1).max(200)])).optional(),
});

/** Writes a planned step, or rewrites one (marked "Updated"). */
export const WriteStep = z.object({ op: z.literal("write_step"), ...WorkspaceRef, step: z.string(), content: StepInput });

export const Act = z.object({ op: z.literal("act"), ...WorkspaceRef, component: z.string(), action: z.string() });
export const ReadActivity = z.object({ op: z.literal("read_activity"), ...WorkspaceRef });
export const Ping = z.object({ op: z.literal("ping") });
/** Every saved lesson document, answered by the app itself (not a lesson window). */
export const ListLessons = z.object({ op: z.literal("list_lessons") });

/** Keyed on `op`, so a bad request names the field that is wrong, not just "Invalid input". */
export const Request = z.discriminatedUnion("op", [OpenWorkspace, AddSteps, AddChapter, WriteStep, GoToStep, Act, ReadActivity, Ping, ListLessons]);
export type Request = z.infer<typeof Request>;
/** A request as sent, before defaults are filled in. */
export type RequestInput = z.input<typeof Request>;
export type RequestOf<K extends Request["op"]> = Extract<Request, { op: K }>;

export interface ProtocolError {
  code: "invalid" | "not_found" | "unavailable" | "internal";
  message: string;
  /** Specific problems, each one readable line, so the AI can fix its call. */
  issues?: string[];
}

export type Response<T = unknown> = { ok: true; result: T } | { ok: false; error: ProtocolError };

/** Envelope on the wire between the MCP server and the app. */
export interface Envelope<T> {
  id: string;
  body: T;
}
