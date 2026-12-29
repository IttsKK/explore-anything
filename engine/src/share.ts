import { StepInput, type Chapter, type LessonStep, type StepDraft, type Workspace } from "@explore/protocol";
import { z } from "zod";
import { invalid } from "./failure.ts";
import type { Registry } from "./registry.ts";
import { chaptersOf, createWorkspace, writeStep } from "./workspace.ts";

/**
 * A lesson as it travels between people: what was taught, and nothing about who learned it.
 * Answers, activity, progress, dates and the workspace id all stay behind.
 *
 * It's small enough (about 3 KB for a typical lesson) to live inside a link, after the #, which
 * browsers never send to a server. So sharing needs no account, no upload and no backend.
 */
const Id = z.string().regex(/^[a-z][a-z0-9]{0,11}$/);
const Title = z.string().min(1).max(60);
const SharedStep = z.object({ id: Id, title: Title, chapter: Id.optional(), content: StepInput });
export const SharedLesson = z.object({
  title: Title,
  topic: z.string().min(1).max(40).optional(),
  figures: z.boolean().optional(),
  chapters: z.array(z.object({ id: Id, title: Title, practice: z.boolean().optional(), fresh: z.boolean().optional(), aside: z.boolean().optional(), from: Id.optional() })).max(24),
  steps: z.array(SharedStep).min(1).max(120),
});
export type SharedLesson = z.infer<typeof SharedLesson>;

/** The first character of a link's payload: how it was packed. */
const VERSION = "1";
/** Far past any real lesson (the largest so far is 60 KB): a link can't unpack into something that fills memory. */
const MAX_BYTES = 1_000_000;

const contentOf = ({ id: _id, title: _title, revision: _revision, ...content }: LessonStep): StepDraft => content;

/** The shareable part of a lesson: its written steps only, so a link never shows a plan with holes in it. */
export function toShared(ws: Workspace): SharedLesson {
  const steps = ws.plan.flatMap((p) => {
    const step = ws.steps[p.id];
    return step ? [{ id: p.id, title: step.title, ...(p.chapter ? { chapter: p.chapter } : {}), content: contentOf(step) }] : [];
  });
  if (!steps.length) throw invalid("Nothing in this lesson is written yet.");
  const used = new Set(steps.map((s) => s.chapter));
  const written = new Set(steps.map((s) => s.id));
  const chapters = chaptersOf(ws)
    .filter((c, i) => used.has(c.id) || (i === 0 && used.has(undefined)))
    .map(({ from, ...c }) => ({ ...c, ...(from && written.has(from) ? { from } : {}) }));
  return SharedLesson.parse({ title: ws.title, ...(ws.topic ? { topic: ws.topic } : {}), ...(ws.figures ? { figures: true } : {}), chapters, steps });
}

/**
 * A fresh workspace from a shared lesson. It may come from anyone, so it's treated as an agent's
 * writing is: every step goes through the same validation, against the kits this Explore Anything has.
 */
export function fromShared(raw: unknown, registry: Registry): Workspace {
  const parsed = SharedLesson.safeParse(raw);
  if (!parsed.success) throw invalid("This isn't an Explore Anything lesson.");
  const { title, topic, figures, chapters, steps } = parsed.data;
  const ids = new Set(steps.map((s) => s.id));
  if (ids.size !== steps.length) throw invalid("This lesson lists a step twice.");
  let ws = createWorkspace(title, steps.map((s) => s.title), { figures: figures === true, ...(topic ? { topic } : {}) });
  ws = {
    ...ws,
    plan: steps.map((s) => ({ id: s.id, title: s.title, ...(s.chapter ? { chapter: s.chapter } : {}) })),
    ...(chapters.length ? { chapters: chapters as Chapter[] } : {}),
    at: steps[0]!.id,
  };
  for (const s of steps) ws = writeStep(ws, s.id, s.content, registry).workspace;
  return ws;
}

/** Packs a lesson into text that's safe in a link. */
export async function packLesson(lesson: SharedLesson): Promise<string> {
  const packed = await through(new TextEncoder().encode(JSON.stringify(lesson)), new CompressionStream("deflate-raw"));
  let binary = "";
  for (const byte of packed) binary += String.fromCharCode(byte);
  return VERSION + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Unpacks what packLesson made. Only its packing is checked here; fromShared does the real checking. */
export async function unpackLesson(text: string): Promise<unknown> {
  if (/^[2-9a-z]/i.test(text)) throw invalid("This link was made by a newer Explore Anything.");
  try {
    if (text[0] !== VERSION) throw new Error("no version");
    const packed = Uint8Array.from(atob(text.slice(1).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(await through(packed, new DecompressionStream("deflate-raw"))));
  } catch {
    throw invalid("This lesson link is damaged or incomplete. Ask for it again.");
  }
}

/** Runs bytes through a (de)compressor, giving up as soon as too much comes out. */
async function through(bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const reader = new Blob([bytes]).stream().pipeThrough(by).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("too big");
    }
    chunks.push(next.value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}
