import type { StepDraft, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { buildStage, createWorkspace, findLessons, groupLessons, progressOf, record, recentOnTopic, summarize, summarizeAll, toDocument, writeStep } from "../src/index.ts";
import { registry, testKit } from "./fixture.ts";

const step: StepDraft = {
  text: "Turn the dial.",
  controls: ["p"],
  changes: [
    { do: "define", values: { p: { value: 2, min: 0, max: 10 } } },
    { do: "add", items: [{ id: "a", kind: "test.dial", state: { value: { "=": "p" } }, display: {} }] },
  ],
};
const later: StepDraft = { text: "Again.", changes: [{ do: "set", values: { p: 5 } }] };

const T0 = new Date("2026-12-10T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

/** A written lesson, opened at `opened` minutes and used until `until` minutes (none: never touched). */
function lesson(title: string, { topic, opened = 0, until, steps = 2 }: { topic?: string; opened?: number; until?: number; steps?: number } = {}): Workspace {
  let ws = createWorkspace(title, Array.from({ length: steps }, (_, i) => `Step ${i + 1}`), { now: at(opened), ...(topic ? { topic } : {}) });
  ws = writeStep(ws, "s1", step, registry).workspace;
  for (let i = 2; i <= steps; i++) ws = writeStep(ws, `s${i}`, later, registry).workspace;
  if (until !== undefined) ws = record(ws, { kind: "moved", target: "s2", summary: "Went on." }, at(until));
  ws = { ...ws, updatedAt: at(until ?? opened).toISOString() };
  return ws;
}

const ids = (list: { id: string }[]) => list.map((l) => l.id);

describe("lesson summaries", () => {
  it("reads only lessons with something written, skipping old formats", () => {
    const written = lesson("Fractions", { until: 10 });
    const empty = createWorkspace("Nothing yet", ["One"]);
    const old = { format: "exa.workspace", version: 1, kits: {}, workspace: { id: "ws-old", title: "Old board", items: [] } };
    const list = summarizeAll([toDocument(written, [testKit]), toDocument(empty, [testKit]), old, "junk", null]);
    expect(ids(list)).toEqual([written.id]);
    expect(list[0]).toMatchObject({ title: "Fractions", steps: 2, written: 2, quick: false });
  });

  it("calls a lesson never started, or left within two minutes, a quick look", () => {
    expect(summarize(lesson("A")).quick).toBe(true);
    expect(summarize(lesson("B", { until: 1.5 })).quick).toBe(true);
    expect(summarize(lesson("C", { until: 5 })).quick).toBe(false);
  });

  it("says where the learner got to", () => {
    expect(progressOf(summarize(lesson("A")))).toBe("Not started · 2 steps");
    const moved = lesson("B", { until: 5 });
    expect(progressOf(summarize({ ...moved, at: "s2" }))).toBe("Step 2 of 2");
  });
});

describe("grouping lessons", () => {
  it("groups by topic, and older lessons by shared title words", () => {
    const groups = groupLessons(
      [
        lesson("Supply and demand", { until: 10 }),
        lesson("Supply and demand graphs", { until: 20, opened: 15 }),
        lesson("Supply, demand and elasticity", { until: 40, opened: 30 }),
        lesson("Shortages", { topic: "Supply and demand", until: 60, opened: 50 }),
        lesson("Handshakes", { until: 80, opened: 70 }),
      ].map(summarize),
    );
    expect(groups.map((g) => [g.name, g.lessons.length])).toEqual([
      ["Handshakes", 1],
      ["Supply and demand", 4],
    ]);
  });

  it("never merges two different topics, even through a lesson without one", () => {
    const groups = groupLessons(
      [
        lesson("Supply curves", { topic: "Supply and demand", until: 10 }),
        lesson("Demand in labour markets", { topic: "Labour markets", until: 20, opened: 12 }),
        lesson("Supply and demand in labour markets", { until: 30, opened: 22 }),
      ].map(summarize),
    );
    expect(groups).toHaveLength(2);
  });

  it("folds quick looks into a row of their group, and gathers loose ones at the end", () => {
    const groups = groupLessons(
      [
        lesson("Fractions", { until: 30 }),
        lesson("Adding fractions", { opened: 40 }),
        lesson("Why is the sky blue", { opened: 50 }),
        lesson("Tides", { opened: 60, until: 61 }),
      ].map(summarize),
    );
    const fractions = groups.find((g) => g.name === "Fractions")!;
    expect([fractions.lessons.length, fractions.quick.length]).toEqual([1, 1]);
    expect(groups.at(-1)).toMatchObject({ key: "quick", name: "Quick looks" });
    expect(groups.at(-1)!.quick.map((l) => l.title)).toEqual(["Tides", "Why is the sky blue"]);
  });
});

describe("finding lessons", () => {
  it("matches words in titles, topics and steps, best first", () => {
    const a = lesson("Elasticity", { topic: "Supply and demand", until: 10 });
    const b = lesson("Handshakes", { until: 20, opened: 15 });
    const found = findLessons([a, b].map(summarize), "elastic");
    expect(ids(found)).toEqual([a.id]);
    expect(ids(findLessons([a, b].map(summarize), "demand"))).toEqual([a.id]);
    expect(ids(findLessons([a, b].map(summarize), ""))).toEqual([b.id, a.id]);
  });
});

describe("a recent lesson on the same topic", () => {
  it("is named for a new lesson on it, within a week", () => {
    const old = lesson("Supply and demand graphs", { until: 10 });
    const now = at(60 * 24);
    expect(recentOnTopic([summarize(old)], { id: "new", title: "Supply and demand shifts" }, { now })?.id).toBe(old.id);
    expect(recentOnTopic([summarize(old)], { id: "new", title: "Tides" }, { now })).toBeUndefined();
    expect(recentOnTopic([summarize(old)], { id: "new", title: "Supply and demand shifts" }, { now: at(60 * 24 * 9) })).toBeUndefined();
  });
});

describe("lessons combined by an earlier Explore Anything", () => {
  /**
   * Combining was removed. Saves from before still carry combinedFrom (the combined lesson,
   * each original a chapter that starts fresh) and combinedInto (the originals): they load,
   * the fields are ignored, and every lesson shows again.
   */
  function oldSaves() {
    const a = lesson("Supply", { until: 10 });
    const b = lesson("Demand", { until: 30, opened: 20 });
    const combined = {
      ...lesson("Supply and demand", { opened: 100, steps: 4 }),
      chapters: [{ id: "c1", title: "Supply", fresh: true }, { id: "c2", title: "Demand", fresh: true }],
      combinedFrom: [a.id, b.id],
    } as Workspace;
    combined.plan = combined.plan.map((p, i) => ({ ...p, chapter: i < 2 ? "c1" : "c2" }));
    // Each chapter opens with its lesson's first step.
    combined.steps = { ...combined.steps, s3: { ...combined.steps.s1!, id: "s3" } };
    // Its activity came from the originals, so it is older than the lesson itself.
    combined.activity = [...a.activity, ...b.activity];
    const originals = [a, b].map((o) => ({ ...o, combinedInto: combined.id }));
    return { combined, originals, a, b };
  }

  it("still load, and the lessons hidden behind a combined one show again", () => {
    const { combined, originals, a, b } = oldSaves();
    const list = summarizeAll([combined, ...originals].map((w) => toDocument(w, [testKit])));
    expect(ids(list).sort()).toEqual([combined.id, a.id, b.id].sort());
    expect(list.every((l) => !("combinedFrom" in l) && !("combinedInto" in l))).toBe(true);
    const shown = groupLessons(list).flatMap((g) => [...g.lessons, ...g.quick]);
    expect(ids(shown).sort()).toEqual(ids(list).sort());
    expect(ids(findLessons(list, "demand")).sort()).toEqual([combined.id, b.id].sort());
  });

  it("keep each chapter's own visual, and the combined lesson isn't a quick look", () => {
    const { combined } = oldSaves();
    // The second chapter starts empty, as its lesson did on its own.
    expect(buildStage(combined, "s3", registry).values.p!.value).toBe(2);
    expect(buildStage(combined, "s4", registry).values.p!.value).toBe(5);
    expect(() => writeStep(combined, "s3", step, registry)).not.toThrow();
    expect(summarize(combined).quick).toBe(false);
  });
});
