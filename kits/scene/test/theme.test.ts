import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

it("hands the sandbox every colour its page and runtime use", () => {
  const frame = read("../src/live/frame.ts");
  const passed = new Set(/TOKENS = \[([\s\S]*?)\]/.exec(frame)![1]!.match(/[\w-]+(?=")/g));
  const used = ["../src/live/runtime/core.js", "../src/live/runtime/fluid.js", "../src/live/runtime/orbit.js", "../src/live/runtime/plot.js", "../src/live/runtime/sound.js"].map(read).concat(frame).flatMap((s) => s.match(/var\(--exa-[\w-]+/g) ?? []);
  const named = [...read("../src/live/runtime/core.js").match(/const TONES = \{([\s\S]*?)\}/)![1]!.matchAll(/: "([\w-]+)"/g)].map((m) => m[1]!);
  const missing = [...used.map((u) => u.slice(10)), ...named].filter((t) => t && !passed.has(t) && !t.endsWith("-"));
  expect([...new Set(missing)]).toEqual([]);
});
