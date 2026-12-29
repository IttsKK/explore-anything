/** The studio's view of a kit, from the dev server (app/studio.ts). */
export interface KitSummary {
  id: string;
  status: Status;
  idea: boolean;
  spec: boolean;
  built: boolean;
  examples: string[];
  gates: { at: number; failed: { name: string; problems: string[] }[]; passed: string[] } | null;
  shots: string[];
  notes: { open: number; fixed: number; proposed: number };
}

export const STAGES = ["concept", "rework", "building", "review", "done"] as const;
export type Stage = (typeof STAGES)[number];

export interface Status {
  stage: Stage;
  /** Feedback rounds so far. */
  round: number;
}

/** A reviewer's note, and where they were when they wrote it. */
export interface Note {
  id: string;
  at: string;
  round: number;
  where: Where;
  text: string;
  /** Who wrote it: the owner (the default) or a critic agent, whose notes start as proposals. */
  by?: "owner" | "critic";
  /**
   * proposed: a critic's suggestion, waiting for the owner to agree or dismiss it.
   * open: to fix. fixed: the builder says it's done. done: the owner agrees.
   * dismissed: the owner turned down a proposal.
   */
  status: "proposed" | "open" | "fixed" | "done" | "dismissed";
  /** The builder's answer when it marks the note fixed. */
  reply?: string;
  /** Where the fix belongs, if not where it was seen (see notes.ts: fixOf). */
  fix?: Fix;
}

/**
 * The layer a fix belongs in: the lowest one that would stop the problem in every lesson,
 * not only where it showed. A confusing step caused by a part is a component note; one
 * caused by what kit.json tells the AI is a kit note. `shared` is Explore Anything itself (engine,
 * window, instructions), for every kit.
 */
export type Layer = "shared" | "kit" | "component" | "lesson";
export interface Fix {
  layer: Layer;
  /** The component kind (e.g. "camera.photo") or lesson name; none for shared and kit. */
  item?: string;
}

export interface Where {
  tab: Tab;
  /** The component kind or lesson name being viewed. */
  item?: string;
  /** The lesson step on screen, by number. */
  step?: number;
  /** On the concept tab: the heading of the part of the mockups or plan in view. */
  section?: string;
  /** The part the reviewer clicked or outlined on the preview. */
  mark?: Mark;
  /** Text the reviewer had selected (in the plan, say). */
  quote?: string;
  size?: string;
  theme?: string;
}

/**
 * A marked part of a preview, in the previewed page's CSS pixels at that window size,
 * relative to its viewport with the page scrolled to `scroll`. `what` says in words
 * what it is: the text on it, its kind, the component (kind and id) it's in.
 */
export interface Mark {
  x: number;
  y: number;
  w: number;
  h: number;
  scroll?: number;
  what: string;
}

export type Tab = "concept" | "components" | "lessons" | "gates";

const base = (id: string) => `/__studio/kits/${encodeURIComponent(id)}`;

export const listKits = (): Promise<KitSummary[]> => fetch("/__studio/kits").then((r) => r.json());
export const readSpec = (id: string): Promise<string> => fetch(`${base(id)}/spec`).then((r) => (r.ok ? r.text() : ""));
export const ideaUrl = (id: string) => `${base(id)}/idea/`;
export const shotUrl = (id: string, file: string) => `${base(id)}/shots/${file}`;
export const readNotes = (id: string): Promise<Note[]> => fetch(`${base(id)}/notes`).then((r) => r.json()).then((d) => d.notes ?? []);
export const writeNotes = (id: string, notes: Note[]) => fetch(`${base(id)}/notes`, { method: "PUT", body: JSON.stringify({ notes }) });
export const writeStatus = (id: string, status: Status) => fetch(`${base(id)}/status`, { method: "PUT", body: JSON.stringify(status) });

/** A fresh agent answering a learner's question in the studio (app/fresh.ts). */
export interface FreshRun {
  id: string;
  kit: string;
  question: string;
  model?: string;
  /** The model the agent said it is, once it starts. */
  resolvedModel?: string;
  /** Taught with the kit's concept (kits/<kit>/idea/kit.json), before it's built. */
  concept: boolean;
  /** Taught with every kit but this one. */
  without?: boolean;
  /** The lesson's name once saved: fresh-<kit>-<slug>. */
  name: string;
  state: "starting" | "waiting" | "writing" | "saved" | "no-lesson" | "failed";
  /** The live window (a dev-hub page) while its hub runs. */
  page?: string;
  log: string[];
  error?: string;
  at: string;
}

export const FRESH_DONE = ["saved", "no-lesson", "failed"];
export const readFresh = (): Promise<FreshRun | null> => fetch("/__studio/fresh").then((r) => r.json());
export async function startFresh(kit: string, question: string, model?: string, without = false): Promise<FreshRun> {
  const r = await fetch("/__studio/fresh", { method: "POST", body: JSON.stringify({ kit, question, model, without }) });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
export const stopFresh = (): Promise<FreshRun | null> => fetch("/__studio/fresh", { method: "DELETE" }).then((r) => r.json());

/** Models a fresh agent can be, by exact id (app/fresh.ts); the first is the default. */
export const MODELS = [
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5" },
  { id: "claude-opus-5-5", label: "Opus 5.5" },
  { id: "claude-haiku-5-5", label: "Haiku 5.5" },
] as const;
const MODEL_NAMES: Record<string, string> = Object.fromEntries(MODELS.map((m) => [m.id, m.label]));
/** A run's model in words: what the agent reported, else what was asked for. */
export const modelName = (run: Pick<FreshRun, "model" | "resolvedModel">) => {
  const id = [run.resolvedModel, run.model].find((m) => m && m !== "default" && m !== "unknown");
  return id ? (MODEL_NAMES[id.replace(/\[.*\]$/, "")] ?? id) : "";
};
