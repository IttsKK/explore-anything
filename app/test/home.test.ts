import { groupLessons } from "@explore/engine";
import type { LessonSummary } from "@explore/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPIED, copyPrompt, editPrompt, NOT_COPIED } from "../src/home/copy.ts";
import { sectionsOf } from "../src/home/sections.ts";
import { pictureFor, ThumbCache } from "../src/home/thumbs.ts";
import type { Theme, ThumbInfo } from "../src/lib/api.ts";

const lesson = (id: string, title: string, { topic, quick = false, day = 1 }: { topic?: string; quick?: boolean; day?: number } = {}): LessonSummary => {
  const at = new Date(Date.UTC(2026, 11, day)).toISOString();
  return { id, title, ...(topic ? { topic } : {}), createdAt: at, updatedAt: at, steps: 3, written: 3, done: 0, tasks: 0, at: 1, finished: false, quick, chapters: [title], outline: [] };
};

describe("home's sections", () => {
  it("heads a subject with several lessons, gathers the rest, and folds every quick look at the end", () => {
    const { sections, quick } = sectionsOf(
      groupLessons([
        lesson("a", "Shortages", { topic: "Supply and demand", day: 9 }),
        lesson("b", "Elasticity", { topic: "Supply and demand", day: 5 }),
        lesson("c", "Tides", { day: 8 }),
        lesson("d", "Handshakes", { day: 2 }),
        lesson("e", "Price floors", { topic: "Supply and demand", quick: true, day: 7 }),
        lesson("f", "Why is the sky blue", { quick: true, day: 6 }),
      ]),
    );
    expect(sections.map((s) => [s.title, s.lessons.map((l) => l.id)])).toEqual([
      ["Supply and demand", ["a", "b"]],
      ["Other lessons", ["c", "d"]],
    ]);
    expect(quick.map((l) => l.id)).toEqual(["e", "f"]);
  });

  it("gives no heading to lessons on subjects of their own when they come first", () => {
    const { sections } = sectionsOf(groupLessons([lesson("c", "Tides", { day: 9 }), lesson("a", "Shortages", { topic: "Markets", day: 5 }), lesson("b", "Elasticity", { topic: "Markets", day: 4 })]));
    expect(sections.map((s) => s.title)).toEqual([undefined, "Markets"]);
  });
});

/** A thumbnail store in memory, as the app's commands would answer. */
function store() {
  const files = new Map<string, { saved: number; bytes: string }>();
  const loads: string[] = [];
  return {
    files,
    loads,
    put: (id: string, theme: Theme, saved: number, bytes = `${id}-${theme}-${saved}`) => files.set(`${id} ${theme}`, { saved, bytes }),
    listThumbnails: async (): Promise<ThumbInfo[]> => [...files].map(([key, f]) => ({ id: key.split(" ")[0]!, theme: key.split(" ")[1] as Theme, saved: f.saved })),
    loadThumbnail: async (id: string, theme: Theme) => {
      loads.push(`${id} ${theme}`);
      const f = files.get(`${id} ${theme}`);
      return f ? new Blob([f.bytes]) : undefined;
    },
  };
}

describe("home's thumbnails", () => {
  const urls = () => {
    let n = 0;
    const revoked: string[] = [];
    return { revoked, create: () => `blob:${++n}`, revoke: (u: string) => void revoked.push(u) };
  };

  it("shows saved ones, and nothing for a lesson without one (its tile)", async () => {
    const s = store();
    s.put("a", "light", 1);
    const cache = new ThumbCache(s, urls());
    const shown = await cache.refresh();
    expect(shown).toEqual({ a: { light: "blob:1" } });
    expect(shown.b).toBeUndefined();
    expect(pictureFor(shown.b, "light")).toBeUndefined();
  });

  it("fetches only new or newer ones, and lets go of ones whose lesson is gone", async () => {
    const s = store();
    const u = urls();
    s.put("a", "light", 1);
    s.put("b", "light", 1);
    const cache = new ThumbCache(s, u);
    await cache.refresh();
    expect(s.loads.sort()).toEqual(["a light", "b light"]);
    // Nothing changed: nothing fetched again.
    s.loads.length = 0;
    await cache.refresh();
    expect(s.loads).toEqual([]);
    // Stale: a lesson window saved a newer one; the old URL is let go.
    s.put("a", "light", 2);
    s.files.delete("b light");
    const shown = await cache.refresh();
    expect(s.loads).toEqual(["a light"]);
    expect(shown).toEqual({ a: { light: "blob:3" } });
    expect(u.revoked.sort()).toEqual(["blob:1", "blob:2"]);
  });

  it("keeps the one shown when a newer one can't be read yet", async () => {
    const s = store();
    s.put("a", "light", 1);
    const cache = new ThumbCache(s, urls());
    await cache.refresh();
    s.put("a", "light", 2, "");
    expect(await cache.refresh()).toEqual({ a: { light: "blob:1" } });
  });

  it("drops one that won't draw until a newer one is saved", async () => {
    const s = store();
    s.put("a", "light", 1);
    const cache = new ThumbCache(s, urls());
    await cache.refresh();
    cache.broken("a", "light");
    s.loads.length = 0;
    expect(await cache.refresh()).toEqual({});
    expect(s.loads).toEqual([]);
    s.put("a", "light", 2);
    expect(await cache.refresh()).toEqual({ a: { light: "blob:2" } });
  });

  it("picks the picture taken in home's theme, else the other one", () => {
    expect(pictureFor({ light: "L", dark: "D" }, "dark")).toEqual({ src: "D", theme: "dark" });
    expect(pictureFor({ light: "L" }, "dark")).toEqual({ src: "L", theme: "light" });
    expect(pictureFor({ dark: "D" }, "light")).toEqual({ src: "D", theme: "dark" });
  });
});

describe("edit with your agent", () => {
  afterEach(() => vi.unstubAllGlobals());
  const l = lesson("ws-20261217-abcde", "Supply and demand");

  it("asks the agent to reopen this lesson by its workspace id, then change or continue it", () => {
    expect(editPrompt(l)).toContain('open_lesson with workspace "ws-20261217-abcde"');
    expect(editPrompt(l)).toMatch(/"Supply and demand".*change or continue it/);
  });

  it("confirms the copy, through the clipboard or its fallback, and says so when both fail", async () => {
    const field = { value: "", style: {}, setAttribute() {}, select() {}, remove() {} };
    let copied = true;
    vi.stubGlobal("document", { createElement: () => field, body: { append() {} }, execCommand: () => copied });
    vi.stubGlobal("navigator", { clipboard: { writeText: async () => undefined } });
    expect(await copyPrompt(l)).toBe(COPIED);
    vi.stubGlobal("navigator", { clipboard: { writeText: async () => Promise.reject(new Error("not allowed")) } });
    expect(await copyPrompt(l)).toBe(COPIED);
    expect(field.value).toBe(editPrompt(l));
    copied = false;
    expect(await copyPrompt(l)).toBe(NOT_COPIED);
  });
});
