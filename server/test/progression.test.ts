import { expect, it } from "vitest";
import { addChapter, createWorkspace, Registry, writeStep } from "@explore/engine";
import { builtInKits } from "../src/kits.ts";

it("stops caption-only updates to an inherited drawing but allows a real change", () => {
  const registry = new Registry(builtInKits);
  const shapes = [
    { kind: "rect", id: "shop", x: 40, y: 30, w: 40, h: 25 },
    { kind: "circle", id: "owner", x: 20, y: 40, r: 8 },
  ];
  const start = writeStep(createWorkspace("Ownership", ["Start"]), "s1", {
    text: "Follow the owner.",
    changes: [{ do: "add", items: [{ id: "drawing", kind: "sketch.drawing", state: { frame: [160, 90], shapes } }] }],
  }, registry, true);
  const next = addChapter(start.workspace, "Review", ["Inspect", "Compare"]);
  const focus = (target: string) => ({
    text: "Look at the " + target,
    changes: [{ do: "update" as const, patches: [{ id: "drawing", state: { focus: [target], note: target } }] }],
  });
  const first = writeStep(next.workspace, "s2", focus("shop"), registry, true);
  expect(() => writeStep(first.workspace, "s3", focus("owner"), registry, true)).toThrow(/repeat the same visual/);
  expect(writeStep(first.workspace, "s3", {
    text: "Now a second owner joins.",
    changes: [{ do: "update", patches: [{ id: "drawing", state: { shapes: [...shapes, { ...shapes[1], id: "partner", x: 100 }] } }] }],
  }, registry, true).step.id).toBe("s3");
});
