import type { StepDraft, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { addChapter, buildStage, chapterPlan, chaptersOf, createWorkspace, stageBefore, writeStep } from "../src/index.ts";
import { registry } from "./fixture.ts";

const dial = (id: string, value: number): StepDraft => ({
  text: `Meet ${id}.`,
  changes: [{ do: "add", items: [{ id, kind: "test.dial", state: { value }, display: {} }] }],
});

/** Two chapters, both written; the learner is on s2 of the first. */
const lesson = (): Workspace => {
  let ws = createWorkspace("Main", ["One", "Two"]);
  ws = writeStep(ws, "s1", dial("a", 1), registry).workspace;
  ws = writeStep(ws, "s2", dial("b", 2), registry).workspace;
  ws = addChapter(ws, "Later", ["Three"], "end").workspace;
  ws = writeStep(ws, "s3", dial("c", 3), registry).workspace;
  return { ...ws, at: "s2" };
};
const ids = (ws: Workspace, id: string) => buildStage(ws, id, registry).items.map((i) => i.id);

describe("adding a chapter where it's needed", () => {
  it("puts a chapter before the learner's, as a side trip that remembers where they were", () => {
    const { workspace, chapter, ids: added } = addChapter(lesson(), "Basics", ["Ground up", "Check"], "before");
    expect(chaptersOf(workspace).map((c) => c.title)).toEqual(["Basics", "Main", "Later"]);
    expect(workspace.plan.map((p) => p.id)).toEqual(["s4", "s5", "s1", "s2", "s3"]);
    expect(chaptersOf(workspace)[0]).toMatchObject({ id: chapter, aside: true, from: "s2" });
    expect(added).toEqual(["s4", "s5"]);
  });

  it("defaults to right after the learner's chapter", () => {
    const { workspace } = addChapter(lesson(), "Deeper", ["More"]);
    expect(chaptersOf(workspace).map((c) => c.title)).toEqual(["Main", "Deeper", "Later"]);
    expect(chapterPlan(workspace, "c3").map((p) => p.id)).toEqual(["s4"]);
    expect(workspace.plan.map((p) => p.id)).toEqual(["s1", "s2", "s4", "s3"]);
  });

  it("appends at the end without making a side trip", () => {
    const { workspace } = addChapter(lesson(), "Practice", ["Drill"], "end");
    expect(chaptersOf(workspace).at(-1)).toEqual({ id: "c3", title: "Practice" });
    const last = addChapter({ ...lesson(), at: "s3" }, "Next", ["Go"]).workspace;
    expect(chaptersOf(last).at(-1)).toEqual({ id: "c3", title: "Next" });
  });

  it("keeps a side trip's visual to itself", () => {
    let ws = addChapter(lesson(), "Deeper", ["More"], "after").workspace;
    // It starts from the main chapters before it...
    expect(stageBefore(ws, "s4", registry).items.map((i) => i.id)).toEqual(["a", "b"]);
    ws = writeStep(ws, "s4", { text: "Swap.", changes: [{ do: "remove", ids: ["b"] }, ...dial("c", 9).changes!] }, registry).workspace;
    expect(ids(ws, "s4")).toEqual(["a", "c"]);
    // ...and the chapter after carries on as if it weren't there (its own c is still added cleanly).
    expect(ids(ws, "s3")).toEqual(["a", "b", "c"]);
    expect(buildStage(ws, "s3", registry).items.find((i) => i.id === "c")!.state.value).toBe(3);
  });

  it("starts a basics chapter before the first one from an empty visual", () => {
    let ws = addChapter(lesson(), "Basics", ["Ground up"], "before").workspace;
    expect(stageBefore(ws, "s4", registry).items).toEqual([]);
    ws = writeStep(ws, "s4", dial("a", 5), registry).workspace;
    expect(ids(ws, "s1")).toEqual(["a"]);
    expect(buildStage(ws, "s1", registry).items[0]!.state.value).toBe(1);
    // Rewriting a main step still checks the steps after it, past the side trip.
    expect(() => writeStep(ws, "s1", dial("c", 1), registry)).toThrow(/would stop working/);
  });

  it("instead: takes the place of the learner's chapter and every one after it", () => {
    const old = lesson();
    const { workspace: ws, chapter, ids: added } = addChapter(old, "On your own cube", ["Show it", "Do it"], "instead");
    // They were in the first chapter, so it's a new lesson under the same id. No step id is used twice.
    expect([ws.id, ws.title, ws.at]).toEqual([old.id, "On your own cube", "s4"]);
    expect([chaptersOf(ws).map((c) => c.id), added, ws.steps]).toEqual([[chapter], ["s4", "s5"], {}]);
    expect(stageBefore(ws, "s4", registry).items).toEqual([]);
  });

  it("instead: keeps the chapters before theirs, and builds on them", () => {
    const old: Workspace = { ...lesson(), at: "s3" };
    const { workspace: ws } = addChapter(old, "Another way", ["New"], "instead");
    expect([ws.title, ws.plan.map((p) => p.id), Object.keys(ws.steps)]).toEqual(["Main", ["s1", "s2", "s4"], ["s1", "s2"]]);
    expect(chaptersOf(ws).at(-1)).toEqual({ id: "c3", title: "Another way" });
    expect(stageBefore(ws, "s4", registry).items.map((i) => i.id)).toEqual(["a", "b"]);
  });
});
