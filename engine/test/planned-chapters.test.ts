import { describe, expect, it } from "vitest";
import { chapterOf, chapterPlan, chaptersOf, createWorkspace } from "../src/index.ts";

describe("a lesson planned in chapters", () => {
  const ws = createWorkspace("Shares", [{ title: "What a share is", steps: ["Own", "Price"] }, { title: "Day trading", steps: ["Trade"] }], { practice: true });
  it("numbers steps straight through and gives each its chapter", () => {
    expect(ws.plan.map((p) => p.id)).toEqual(["s1", "s2", "s3"]);
    expect(chapterPlan(ws, "c1").map((p) => p.title)).toEqual(["Own", "Price"]);
    expect(chapterOf(ws, "s3").title).toBe("Day trading");
    expect(ws.at).toBe("s1");
  });
  it("carries straight on: a planned chapter is no side trip, and practice comes last", () => {
    expect(chaptersOf(ws).some((c) => c.aside)).toBe(false);
    expect(chaptersOf(ws).map((c) => !!c.practice)).toEqual([false, true]);
  });
  it("calls a single chapter by the lesson's name", () => {
    expect(chaptersOf(createWorkspace("Shares", [{ title: "Part one", steps: ["Own"] }]))).toEqual([{ id: "c1", title: "Shares" }]);
  });
  it("has no chapters in an explainer", () => {
    expect(() => createWorkspace("Shares", [{ title: "A", steps: ["One"] }, { title: "B", steps: ["Two"] }], { figures: true })).toThrow(/no chapters/);
  });
});
