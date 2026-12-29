import { lessons, sources, type LessonKind } from "../script.ts";
import { modelName } from "./api.ts";
import { isShowcase, kitOf } from "./showcase.ts";

/**
 * Where each lesson sits in the studio. Nothing is moved or deleted on disk: tests, scripts
 * and kit reviews keep every file where it is. This only decides what the normal views show.
 *
 *   showcase  the hand-picked best (showcase.ts)
 *   example   shipped examples: docs/examples and each kit's examples/
 *   figure    figure sets: docs/figures
 *   fresh     current generations: coverage runs (by TAG) and questions asked in the studio
 *   archive   kept, out of the way: earlier runs and questions, prototypes, regression fixtures
 *
 * A generation is current when it was saved after CURRENT_SINCE, or its run tag is a
 * wow run (wow1, wow2, …). New coverage tags therefore show up under Runs on their own.
 */
export const CURRENT_SINCE = "2026-12-20T06:00:00.000Z";
const CURRENT_TAG = /^wow\d+/;

export type Shelf = "showcase" | "example" | "figure" | "fresh" | "archive";
export type ArchiveWhy = "run" | "question" | "prototype" | "fixture";
export const ARCHIVE_LABEL: Record<ArchiveWhy, string> = {
  run: "Earlier coverage runs",
  question: "Earlier questions",
  prototype: "Concept prototypes",
  fixture: "Regression fixtures and owner reports",
};

/** One of them, in a lesson's header. */
export const ARCHIVE_ONE: Record<ArchiveWhy, string> = { run: "Earlier run", question: "Earlier question", prototype: "Prototype", fixture: "Fixture" };

export interface Entry {
  name: string;
  title: string;
  shelf: Shelf;
  kind: LessonKind;
  kit?: string;
  /** Archive only: why it's there. */
  why?: ArchiveWhy;
  /** A coverage run's tag and question id (cover3, wow1 …). */
  run?: string;
  qid?: string;
  domain?: string;
  question?: string;
  model?: string;
  at?: string;
  steps: number;
  /** Lower-case text the search matches against. */
  text: string;
}

// Every question bank coverage runs draw from (coverage.json, demos.json, …).
type Question = { id: string; domain: string; question: string };
const banks = import.meta.glob<{ questions?: Question[] }>("../../../../docs/kits/*.json", { eager: true, import: "default" });
const QUESTIONS: Question[] = Object.values(banks).flatMap((b) => (Array.isArray(b?.questions) ? b.questions : []));
// Longest first, so "wow1-quantum-ssh" is run wow1, question quantum-ssh (not ssh).
const IDS = QUESTIONS.map((q) => q.id).sort((a, b) => b.length - a.length);

/** A coverage lesson's run tag and question id, from its file name (<TAG>-<id>.json). */
export function runOf(name: string): { tag: string; qid: string } | undefined {
  const src = sources[name];
  if (src?.kind !== "trial" || !src.kit) return undefined;
  const stem = name.slice(`fresh-${src.kit}-`.length);
  for (const id of IDS) if (stem.endsWith(`-${id}`) && stem.length > id.length + 1) return { tag: stem.slice(0, -id.length - 1), qid: id };
  // A run from a bank not on disk yet: coverage.mjs marks its lessons, and tags have no hyphen in practice.
  const cut = stem.indexOf("-");
  if (lessons[name]?.fresh && "coverage" in lessons[name]!.fresh! && cut > 0) return { tag: stem.slice(0, cut), qid: stem.slice(cut + 1) };
  return undefined;
}

export const isCurrentRun = (tag: string, at?: string) => CURRENT_TAG.test(tag) || (!!at && at >= CURRENT_SINCE);

export function entry(name: string): Entry {
  const l = lessons[name]!;
  const kind = sources[name]?.kind ?? "example";
  const kit = kitOf(name);
  const f = l.fresh;
  const run = runOf(name);
  let shelf: Shelf;
  let why: ArchiveWhy | undefined;
  if (isShowcase(name)) shelf = "showcase";
  else if (kind === "example") shelf = "example";
  else if (kind === "figure") shelf = "figure";
  else if (kind === "prototype") (shelf = "archive"), (why = "prototype");
  // A review lesson with no agent behind it (hand-written, or an owner's bug report) is a fixture.
  else if (!f || f.model === "owner") (shelf = "archive"), (why = "fixture");
  else if (run ? isCurrentRun(run.tag, f.at) : f.at >= CURRENT_SINCE) shelf = "fresh";
  else (shelf = "archive"), (why = run ? "run" : "question");
  const domain = run ? QUESTIONS.find((q) => q.id === run.qid)?.domain : undefined;
  const model = f && f.model !== "owner" ? modelName({ resolvedModel: f.model }) : undefined;
  return {
    name, title: l.title, shelf, kind, kit, why,
    ...(run ? { run: run.tag, qid: run.qid } : {}),
    ...(domain ? { domain } : {}),
    ...(f ? { question: f.question, at: f.at } : {}),
    ...(model ? { model } : {}),
    steps: l.steps.length,
    text: `${l.title} ${name} ${kit ?? ""} ${run?.tag ?? ""} ${domain ?? ""} ${f?.question ?? ""} ${l.plan.join(" ")}`.toLowerCase(),
  };
}

/** Every lesson, catalogued. Call again after "exa:lessons". */
export const catalog = (): Entry[] => Object.keys(lessons).map(entry);

/** A coverage run's report (.coverage/<TAG>-report.json), from app/studio.ts. */
export interface RunReport {
  tag: string;
  at: string;
  provider?: string;
  requestedModel?: string | null;
  expected: number;
  completed: number;
  stale?: boolean;
  results: { id: string; complete?: boolean; error?: string; name?: string; steps?: number; planned?: number; sheet?: boolean; seconds?: number }[];
}
export const readRuns = (): Promise<RunReport[]> => fetch("/__studio/runs").then((r) => (r.ok ? r.json() : []));
export const sheetUrl = (tag: string, qid: string) => `/__studio/runs/${encodeURIComponent(tag)}/${encodeURIComponent(qid)}.png`;
export const questionOf = (qid: string) => QUESTIONS.find((q) => q.id === qid);

export interface Run {
  tag: string;
  at: string;
  current: boolean;
  report?: RunReport;
  lessons: Entry[];
  /** Questions the report lists that didn't produce a full lesson. */
  missing: { id: string; error?: string }[];
}

/** Coverage runs: lessons grouped by tag, joined with their reports; newest first. */
export function runs(entries: Entry[], reports: RunReport[]): Run[] {
  const by = new Map<string, Run>();
  const get = (tag: string) => by.get(tag) ?? by.set(tag, { tag, at: "", current: false, lessons: [], missing: [] }).get(tag)!;
  for (const e of entries) if (e.run) {
    const r = get(e.run);
    r.lessons.push(e);
    if ((e.at ?? "") > r.at) r.at = e.at!;
  }
  for (const rep of reports) {
    const r = get(rep.tag);
    r.report = rep;
    if (rep.at > r.at) r.at = rep.at;
    r.missing = rep.results
      .filter((x) => !r.lessons.some((l) => l.qid === x.id))
      .map((x) => ({ id: x.id, error: x.complete ? "Finished, but the lesson file has been archived or removed." : (x.error ?? "Didn't finish a full lesson.") }));
  }
  for (const r of by.values()) {
    // A run whose lessons were all archived is no longer fresh.
    r.current = isCurrentRun(r.tag, r.at) && r.lessons.length > 0;
    r.lessons.sort((a, b) => (a.domain ?? "").localeCompare(b.domain ?? "") || a.title.localeCompare(b.title));
  }
  return [...by.values()].sort((a, b) => b.at.localeCompare(a.at));
}

export const when = (at?: string) => (at ? new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
