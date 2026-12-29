import type { RequestInput, StepDraft } from "@explore/protocol";
/**
 * Example lessons replayed as the real protocol requests an AI would send:
 * open with the plan, then write each step. Used by the browser demo (`?view=demo`).
 */
export interface Lesson {
  title: string;
  plan: string[];
  steps: StepDraft[];
  /** A figure set (docs/figures): each step is a figure, opened with open_lesson's figures. */
  figures?: boolean;
  /** Set on lessons a fresh agent wrote in the studio (app/fresh.ts). */
  fresh?: { question: string; model: string; at: string; concept?: boolean; without?: boolean };
}

const files = import.meta.glob<Lesson>(["../../../docs/examples/*.json", "../../../docs/figures/*.json", "../../../kits/*/examples/*.json", "../../../kits/*/idea/lessons/*.json", "../../../kits/*/review/lessons/*.json"], { eager: true, import: "default" });

/**
 * Every example lesson, by file name: docs/examples, docs/figures (figure sets) and each kit's examples/. A concept's
 * prototype lessons (kits/<kit>/idea/lessons/) are "proto-<kit>-<name>", and lessons a fresh
 * agent wrote in the studio (kits/<kit>/review/lessons/) are "fresh-<kit>-<name>".
 */
export const lessons: Record<string, Lesson> = {};

/**
 * Where each lesson came from, for the studio's library: a kit's shipped example, a doc
 * example or figure set, a concept's prototype, or a fresh agent's trial.
 */
export type LessonKind = "example" | "figure" | "prototype" | "trial";
export const sources: Record<string, { kind: LessonKind; kit?: string }> = {};

function load(all: Record<string, Lesson>) {
  for (const name of Object.keys(lessons)) delete lessons[name];
  for (const name of Object.keys(sources)) delete sources[name];
  for (const [path, lesson] of Object.entries(all)) {
    const file = path.split("/").pop()!.replace(/\.json$/, "");
    const made = path.match(/kits\/([^/]+)\/(idea|review)\/lessons\//);
    const kit = path.match(/kits\/([^/]+)\//)?.[1];
    const name = made ? `${made[2] === "idea" ? "proto" : "fresh"}-${made[1]}-${file}` : file;
    lessons[name] = lesson;
    sources[name] = { kind: made ? (made[2] === "idea" ? "prototype" : "trial") : path.includes("/docs/figures/") ? "figure" : "example", ...(kit ? { kit } : {}) };
  }
}
load(files);

// A lesson file changing (a builder's edit, a fresh agent saving one) updates the list in
// place instead of reloading the page, so a reviewer's place and progress survive. Pages
// that list lessons hear "exa:lessons"; a lesson already running stays as it was until restarted.
if (import.meta.hot) {
  import.meta.hot.accept((next) => {
    if (!next) return;
    const fresh = next as unknown as { lessons: typeof lessons; sources: typeof sources };
    const [l, src] = [{ ...fresh.lessons }, { ...fresh.sources }];
    for (const name of Object.keys(lessons)) delete lessons[name];
    for (const name of Object.keys(sources)) delete sources[name];
    Object.assign(lessons, l);
    Object.assign(sources, src);
    window.dispatchEvent(new Event("exa:lessons"));
  });
}

export interface DemoStep {
  label: string;
  request: (workspace: string) => RequestInput;
}

export function script(lesson: Lesson): DemoStep[] {
  return [
    { label: `Open "${lesson.title}"`, request: () => ({ op: "open_workspace", title: lesson.title, plan: lesson.plan, ...(lesson.figures ? { figures: true } : {}), session: "demo" }) },
    ...lesson.steps.map((content, i) => ({
      label: `Write ${lesson.figures ? "figure" : "step"} ${i + 1}: ${lesson.plan[i]}`,
      request: (workspace: string): RequestInput => ({ op: "write_step", workspace, step: `s${i + 1}`, content }),
    })),
  ];
}
