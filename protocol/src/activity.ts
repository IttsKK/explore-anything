/** Something the learner did (or the workspace confirmed), recorded for the AI. */
export type ActivityKind = "changed" | "answered" | "met" | "action" | "moved" | "flagged" | "undo" | "reset" | "finished";

export interface ActivityEvent {
  seq: number;
  at: string;
  kind: ActivityKind;
  /** Step or component id. */
  target?: string;
  /** One readable line for the AI, e.g. "Dragged P to x = 0.62 (slope 1.24)". */
  summary: string;
  detail?: Record<string, unknown>;
}
