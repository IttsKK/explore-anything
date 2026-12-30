import type { KitManifest, Scalar } from "@explore/protocol";
import type { Component } from "svelte";

/**
 * What the workspace gives every component. Components never touch the
 * workspace directly; they describe what happened and publish values.
 */
export interface ComponentContext {
  readonly id: string;
  /** Milliseconds to wait before drawing in, so items added together are choreographed. */
  readonly enterDelay: number;
  /**
   * The learner changed this component. Pass a summary only when the gesture
   * settles (e.g. drag end); that is what gets recorded for the AI.
   */
  change(patch: Record<string, unknown>, summary?: string): void;
  /**
   * Current values of checkable properties, used by goals, predictions and the
   * AI's digest. Merged with earlier values; publish `null` to clear one that
   * no longer applies (e.g. a period once an orbit escapes).
   */
  publish(values: Record<string, Scalar | null>): void;
  /** Registers a named action (e.g. "launch"). Resolves when its outcome is visible. */
  onAction(name: string, run: () => Promise<void>): () => void;
  /** Records a learner action that isn't a state change, e.g. pressing play. */
  record(summary: string, detail?: Record<string, unknown>): void;
  /**
   * Whether a state path (e.g. "shapes.heart.x", array elements by id) follows a lesson
   * value. Live fields change every frame while a value glides or plays: render them
   * as they come. Any other field that changes was changed by a step or the AI: glide
   * it to its new place. Reactive: call it inside $derived or $effect.
   */
  isLive(path: string): boolean;
  /**
   * Whether a learner's drag of this field will stick: true for a plain field, or a
   * live field that is a bare value name ({"=": "p"}), which the drag writes back to
   * p. False for a field driven by a formula: the formula wins on the next frame, so
   * show no drag handle for it. Also false while that value is held for a prediction
   * or estimate: the handle comes back once the learner answers. Reactive, like isLive.
   */
  writable(path: string): boolean;
  /**
   * Whether the step is waiting for the learner to commit to a prediction or estimate. Anything
   * of the component's own that would play the outcome (a button in the picture) waits too. Reactive.
   */
  waiting?(): boolean;
  /** The id of the step being shown. Reactive. */
  step?(): string | undefined;
  /** The answer tapped so far in the step's question, counted from 1; 0 for none. Reactive. */
  guess?(): number;
  /** The component began or ended a walkthrough of its own: the step's sliders and numbers wait until it's over. */
  touring?(on: boolean): void;
  /** The component is asking about cases of its own, which its sliders don't show: they wait until it's over. */
  calling?(on: boolean): void;
  /** The learner did something in the component's own picture (pressed, tapped, typed), so what it reports next can be theirs. */
  acted?(): void;
  /**
   * Keeps something the learner chose to save, such as a recording that shows what went wrong, in
   * ~/.explore-anything/recordings on this computer. Only ever from a button that says so. Resolves to where it went.
   * Missing where the lesson has nowhere to save.
   */
  keepRecording?(name: string, data: Blob): Promise<string>;
}

/** Present while a predict-then-reveal question targets this component. */
export interface PredictMode {
  property: string;
  locked: boolean;
  /** Learner's current prediction. */
  value: number | undefined;
  set(value: number): void;
  /** Filled in after the reveal. */
  actual?: number;
  correct?: boolean;
}

/** Destructure `state` under another name in views: a prop named `state` shadows the `$state` rune. */
export interface ComponentProps<S = Record<string, unknown>, D = Record<string, unknown>> {
  state: S;
  display: D;
  ctx: ComponentContext;
  predict?: PredictMode | undefined;
}

// Components are typed per kit; the renderer only needs the common shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type KitComponent = Component<ComponentProps<any, any>>;

/** What a component's check is given: its state as a step leaves it, and which values the learner can move there. */
export interface CheckInput {
  state: Record<string, unknown>;
  moved: string[];
  /** A value as the learner reads it. */
  format(name: string, value: number): string;
  /** Inside the window, for its size and colours. */
  at: Element;
  /** The step's words, as written. */
  text?: string;
  /** What the step's question does to the values: each answer's picture, and what really happens. */
  plays?: { when: string; values: Record<string, number> }[];
  /** What it reports that the step shows, or asks about. */
  reads?: string[];
  /** The same component's state as the step before left it. */
  before?: Record<string, unknown>;
  /** The step's question, if it asks one. */
  question?: { type: string; prompt: string; options: number };
}

export interface CheckReport {
  /** It would break: the step isn't written. */
  errors: string[];
  /** The learner would trip over it: worth one more edit. */
  fix?: string[];
  warnings: string[];
  /** What it says on screen, setting by setting, for the author to check. */
  said: string[];
  /** Sentences the learner reads that could be backwards or overstated, and weren't tested against the component's own model. */
  claims?: string[];
  /** What it reports before the learner has done anything. */
  start?: Record<string, number | null>;
  /** What the learner will see at a few moments, as one image (a data URL), for an agent that can look at it. */
  picture?: string;
  /** Names it published; missing when it couldn't be tried. */
  publishes?: string[];
  /** Sliders that change nothing in this step, tried both ways: the window leaves them out. */
  idle?: string[];
}

/** A kit as the renderer sees it: its pure manifest plus a view per component type. */
export interface KitUI {
  manifest: KitManifest;
  views: Record<string, KitComponent>;
  /** Components whose content can only be judged by running it: tried out of sight before a step is written. */
  checks?: Record<string, (input: CheckInput) => Promise<CheckReport>>;
}
