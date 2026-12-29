import { fromShared, SharedLesson } from "@explore/engine";
import type { KitUI } from "@explore/kit-core";
import { project } from "@explore/protocol";
import { createRuntime, type WorkspaceRuntime } from "@explore/workspace";

const kits = import.meta.glob<{ default: KitUI }>("../../kits/*/src/ui.ts");
const kitPath = (id: string) => `../../kits/${id}/src/ui.ts`;

/** The kits a lesson draws with: "math.plot" needs math. Only those are fetched. */
function kitsIn(lesson: SharedLesson): string[] {
  const used = new Set<string>();
  JSON.stringify(lesson, (key, value) => {
    if (key === "kind" && typeof value === "string") used.add(value.split(".")[0]!);
    return value;
  });
  return [...used].filter((id) => kitPath(id) in kits);
}

/** A lesson ready to play. Whoever wrote it, it's checked like any agent's writing first; a bad one throws. */
export async function play(raw: unknown): Promise<WorkspaceRuntime> {
  const lesson = SharedLesson.safeParse(raw);
  const ui = lesson.success ? await Promise.all(kitsIn(lesson.data).map(async (id) => (await kits[kitPath(id)]!()).default)) : [];
  const runtime = createRuntime({
    kits: ui,
    host: {
      // Nothing is kept: closing the tab ends it.
      save: () => {},
      guest: { line: "Wondering about something else?", action: "Ask your own AI", href: `${import.meta.env.BASE_URL}#start` },
    },
  });
  runtime.load(fromShared(raw, runtime.registry));
  return runtime;
}

export async function fetchLesson(id: string): Promise<unknown> {
  const res = await fetch(`${import.meta.env.BASE_URL}lessons/${id}.json`);
  if (!res.ok) throw new Error("There's no lesson at this address.");
  const data = await res.json();
  // The dev server hands over the whole gallery file.
  return data.lesson ?? data;
}

export const repo = project.github;
