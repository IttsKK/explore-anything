import { EMPTY_SCOPE, Failure, answerHeld, Registry, createWorkspace, emptyStage, invalid, issuesOf, markViewed, record, retryStep, startOver, toDocument, type ScopeModel } from "@explore/engine";
import type { KitComponent, KitUI } from "@explore/kit-core";
import { Request, type KitManifest, type Response, type Scalar, type Scope, type Stage, type Workspace } from "@explore/protocol";
import { untrack } from "svelte";
import type { Host } from "../host.ts";
import { Actions } from "./actions.ts";
import { BeatPlayer } from "./beats.svelte.ts";
import { History } from "./history.ts";
import { learnerChange, publish, setValue } from "./learner.ts";
import { checkGoal } from "./tasks.ts";
import { glide, stopMotion } from "./motion.ts";
import { enter } from "./navigation.ts";
import { handleRequest } from "./requests.ts";
import { Thumbnails } from "./thumbnail.ts";
import type { Message } from "./message.ts";
import { Values } from "./values.ts";

const SAVE_DELAY = 400;
/** How long a step has to be on screen before it counts as seen (see viewed). */
const VIEWED_MS = 1500;

export interface RuntimeOptions {
  kits: KitUI[];
  host: Host;
  workspace?: Workspace;
}

/**
 * "outline": the plan (while it's being written, or opened from the progress bar).
 * "step": one step and its visual. "recap": the end of a chapter, after its last step.
 */
export type View = "outline" | "step" | "recap";

/**
 * Live state of one window: the lesson, the visual for the step the learner is
 * on (rebuilt from the lesson's changes each time a step starts), and the
 * lesson's values as the learner moves them.
 */
export class WorkspaceRuntime {
  workspace: Workspace = $state.raw(createWorkspace("", []));
  view: View = $state("outline");
  /** True once the learner has left the outline for the first time. */
  started = $state(false);
  /** What's drawn now: the step's stage, as the learner has changed it. */
  stage: Stage = $state.raw(emptyStage());
  /** The lesson's values right now. */
  current: Record<string, number> = $state.raw({});
  model: ScopeModel = $state.raw(EMPTY_SCOPE);
  readonly scope: Scope = $derived(this.model.evaluate(this.current));
  /** Values fed by a component property that no longer applies (an escaped orbit's period): they read "—". */
  empty: string[] = $state.raw([]);
  /** The scope as the learner reads it (readouts, text): empty values, and what's worked out from them, are "—". */
  readonly shown: Scope = $derived(this.empty.length ? this.model.evaluate({ ...this.current, ...Object.fromEntries(this.empty.map((n) => [n, Number.NaN])) }) : this.scope);
  /** Feedback on the latest answer or met goal, shown until the learner moves something. */
  message: Message | undefined = $state();
  /** True once the learner has moved something in this step. */
  touched = $state(false);
  /** A done goal's picture still shows the goal met: its feedback only shows while it does (presentation's slotNow). */
  goalHolds = $state(true);
  /** Components that just satisfied a goal; their frames acknowledge it. */
  flash: { ids: string[]; stamp: number } | undefined = $state();
  canUndo = $state(false);
  /** The component most recently added; the stage brings it into view. */
  focus: { id: string; stamp: number } | undefined = $state();
  /** True once the learner has changed something since the step started. */
  dirty = $state(false);
  /** True once the learner has done something inside a live scene in this step. */
  acted = false;
  /** Which way the learner last moved through the steps (1 on, −1 back, 0 the same step again), for the step's entrance. */
  direction = $state(1);
  /** True once the learner has set the guess in an estimate step. */
  guessed = $state(false);
  /** The answer picked in a prediction, not yet locked in. */
  chosen: number | undefined = $state();
  /** A wrong prediction's picture is showing; what really happens waits for the learner to ask. */
  revealHeld = $state(false);
  /** The part playing its own walkthrough: sliders and numbers wait, since they'd contradict what it shows. */
  touring: string | undefined = $state();
  /** A component asking about cases of its own: the sliders, which say something else, wait. */
  calling: string | undefined = $state();
  /** The value whose play button is running, if any. */
  playing: string | undefined = $state();

  readonly registry: Registry;
  readonly manifests: KitManifest[];
  readonly views = new Map<string, KitComponent>();
  readonly checks = new Map<string, NonNullable<KitUI["checks"]>[string]>();
  /** Latest properties components publish (for goals on components and the AI's digest). Not reactive. */
  readonly values = new Values();
  readonly actions = new Actions();
  readonly history = new History();
  readonly enterDelays = new Map<string, number>();
  readonly host: Host;
  readonly dragging = new Set<string>();
  /** Pictures of the visual for home. */
  readonly thumbs = new Thumbnails(this);
  /** The step's beats: its picture building in order when it opens. */
  readonly beats = new BeatPlayer(this);
  /** True while an action the AI triggered is running: its changes are the AI's, not the learner's. */
  aiActing = false;
  /** The stage as the current step starts, before the learner or a picked answer changed it. */
  entry: Stage = $state.raw(emptyStage());
  /** The step the stage was last built for. */
  builtFor: string | undefined = $state();
  /** The animation frame of a glide or a play run. */
  motion: number | undefined;
  /** How far off a "reach" goal was at the last check, to catch a drag passing over the target. */
  goalMiss: number | undefined;
  /** The first step of the latest follow-up or chapter: the window goes there once it's written. */
  lead: string | undefined;
  /** After a goal snaps mid-drag, the rest of that gesture is ignored so the snap holds. */
  heldUntilSettled = false;
  /** Components the AI just set up: their next values are the new "before", not learner changes. */
  readonly rebaseUntil = new Map<string, number>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private viewTimer: ReturnType<typeof setTimeout> | undefined;

  constructor({ kits, host, workspace }: RuntimeOptions) {
    this.host = host;
    this.manifests = kits.map((k) => k.manifest);
    this.registry = new Registry(this.manifests);
    for (const kit of kits) {
      for (const [type, view] of Object.entries(kit.views)) this.views.set(`${kit.manifest.id}.${type}`, view);
      for (const [type, check] of Object.entries(kit.checks ?? {})) this.checks.set(`${kit.manifest.id}.${type}`, check);
    }
    if (workspace) this.load(workspace);
  }

  /** Shows a lesson: at the learner's step if it's written, otherwise the plan as it's written. */
  load(ws: Workspace): void {
    stopMotion(this);
    this.beats.stop();
    this.values.clear();
    this.enterDelays.clear();
    this.workspace = ws;
    this.started = false;
    this.stage = emptyStage();
    this.entry = emptyStage();
    this.builtFor = undefined;
    this.model = EMPTY_SCOPE;
    this.current = {};
    this.lead = undefined;
    this.revealHeld = false;
    this.chosen = undefined;
    if (ws.steps[ws.at]) enter(this, ws.at, { quiet: true });
    else this.view = "outline";
    // A lesson saved before thumbnails gets one once it's drawn.
    this.thumbs.schedule();
  }

  /** Handles a request from any host. Input is untrusted: it is parsed here, whoever sent it. */
  async handle(raw: unknown): Promise<Response> {
    const parsed = Request.safeParse(raw);
    if (!parsed.success) return { ok: false, error: invalid("Malformed request", issuesOf(parsed.error, "request")).toError() };
    try {
      return { ok: true, result: await handleRequest(this, parsed.data) };
    } catch (e) {
      if (e instanceof Failure) return { ok: false, error: e.toError() };
      return { ok: false, error: { code: "internal", message: e instanceof Error ? e.message : String(e) } };
    }
  }

  /** Replaces the lesson and schedules a save. */
  commit(ws: Workspace): void {
    this.workspace = ws;
    this.canUndo = this.history.canUndo;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.host.save(toDocument(this.workspace, this.manifests)), SAVE_DELAY);
    this.thumbs.schedule();
  }

  /** Moves values smoothly, as a step or reveal would. Tests use it to measure frames while values glide; it never resolves if something interrupts the glide. */
  glide(target: Record<string, number>): Promise<void> {
    return new Promise((done) => glide(this, target, done));
  }

  // ---- learner events ----

  setValue(name: string, value: number, settled: boolean): void {
    setValue(this, name, value, settled);
  }

  /** A component changed itself. A summary means the gesture settled. */
  learnerChange(id: string, patch: Record<string, unknown>, summary?: string): void {
    learnerChange(this, id, patch, summary);
  }

  learnerRecord(id: string, summary: string, detail?: Record<string, unknown>): void {
    if (this.aiActing) return;
    this.commit(record(this.workspace, { kind: "action", target: id, summary, ...(detail ? { detail } : {}) }));
  }

  publish(id: string, values: Record<string, Scalar | null>): void {
    // Components publish from their own effects; nothing read here should become their dependency.
    untrack(() => publish(this, id, values));
  }

  /** Marks components whose upcoming values come from the AI or a new step, not the learner. */
  rebase(ids: string[], ms = 800): void {
    const until = Date.now() + ms;
    for (const id of ids) this.rebaseUntil.set(id, until);
  }

  /** Undoes the learner's last change. An answer already given stays given; a checked estimate waits for answering again. */
  undo(): void {
    if (answerHeld(this.workspace, this.workspace.at)) return;
    const snapshot = this.history.undo();
    if (!snapshot) return;
    stopMotion(this);
    this.current = snapshot.current;
    this.stage = { ...this.stage, items: snapshot.items };
    this.dirty = this.history.canUndo;
    this.commit(record(this.workspace, { kind: "undo", summary: "Undid their last change." }));
    checkGoal(this);
  }

  /** Starts the step's picture again as written. An answer already given stays given (Retry clears it). */
  reset(): void {
    if (answerHeld(this.workspace, this.workspace.at)) return;
    enter(this, this.workspace.at, { quiet: true });
    this.commit(record(this.workspace, { kind: "reset", target: this.workspace.at, summary: "Started the step again." }));
  }

  /**
   * The step on screen counts as seen once it has stayed there a moment, so a step the AI
   * rewrites just after writing it (fixing warnings) isn't marked "Updated".
   */
  noteViewed(id: string): void {
    clearTimeout(this.viewTimer);
    const revision = this.workspace.steps[id]?.revision;
    this.viewTimer = setTimeout(() => {
      const ws = this.workspace;
      if (ws.at === id && this.view === "step" && ws.steps[id]?.revision === revision) this.commit(markViewed(ws, id));
    }, VIEWED_MS);
  }

  /** Clears every answer and goes back to the first step. */
  startOver(): void {
    const ws = startOver(this.workspace);
    this.commit(ws);
    enter(this, ws.at, { quiet: true });
  }

  /** Clears this step's answer so its task can be done again; the visual starts over too. */
  retry(): void {
    const ws = retryStep(this.workspace, this.workspace.at);
    if (ws === this.workspace) return;
    this.commit(ws);
    enter(this, ws.at, { quiet: true });
  }

  /** The learner says something in this step looks wrong or confusing. */
  flag(note: string): void {
    const ws = this.workspace;
    const title = ws.steps[ws.at]?.title ?? ws.at;
    const said = note ? `: "${note}"` : " (no details)";
    this.commit(record(ws, { kind: "flagged", target: ws.at, summary: `Flagged step "${title}" as off${said}. Check it, and rewrite it with write_step if it's wrong.` }));
  }

  removeItem(id: string): void {
    this.values.drop(id);
    this.enterDelays.delete(id);
    this.dragging.delete(id);
  }
}
