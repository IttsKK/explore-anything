import { describe, expect, it } from "vitest";
import type { Note } from "../../app/src/dev/studio/api.ts";
import { fixOf, groupNotes, heading, isHere } from "../../app/src/dev/studio/notes.ts";

const note = (where: Note["where"], fix?: Note["fix"]): Note => ({ id: Math.random().toString(16).slice(2, 10), at: "2026-12-17T00:00:00Z", round: 1, where, text: "x", status: "open", ...(fix ? { fix } : {}) });

describe("studio notes", () => {
  it("files a note where it was written unless it says otherwise", () => {
    expect(fixOf(note({ tab: "lessons", item: "proto-camera-a", step: 2 }))).toEqual({ layer: "lesson", item: "proto-camera-a" });
    expect(fixOf(note({ tab: "components", item: "camera.photo" }))).toEqual({ layer: "component", item: "camera.photo" });
    expect(fixOf(note({ tab: "concept", item: "mockups" }))).toEqual({ layer: "kit" });
    expect(fixOf(note({ tab: "lessons", item: "proto-camera-a" }, { layer: "component", item: "camera.bucket" }))).toEqual({ layer: "component", item: "camera.bucket" });
  });

  it("groups Explore Anything, then the kit, then parts, then lessons", () => {
    const groups = groupNotes([
      note({ tab: "lessons", item: "proto-camera-a", step: 1 }),
      note({ tab: "lessons", item: "proto-camera-a", step: 3 }, { layer: "component", item: "camera.photo" }),
      note({ tab: "concept" }),
      note({ tab: "lessons", item: "proto-camera-a", step: 2 }, { layer: "shared" }),
      note({ tab: "components", item: "camera.bucket" }),
    ]);
    expect(groups.map((g) => heading(g.fix, "camera"))).toEqual(["Explore Anything (shared)", "camera kit", "bucket", "photo", "a"]);
  });

  it("knows which notes are on the step on screen", () => {
    const n = note({ tab: "lessons", item: "fresh-camera-b", step: 2 }, { layer: "kit" });
    expect(isHere(n, { tab: "lessons", item: "fresh-camera-b", step: 2 })).toBe(true);
    expect(isHere(n, { tab: "lessons", item: "fresh-camera-b", step: 3 })).toBe(false);
    expect(isHere(n, { tab: "lessons", item: "fresh-camera-c", step: 2 })).toBe(false);
  });
});
