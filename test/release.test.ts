import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

it("the plugin carries the same skill setup installs", () => {
  expect(read("plugin/skills/explore-anything/SKILL.md")).toBe(read("installer/skill/explore-anything/SKILL.md"));
});

it("every place that names the version agrees", () => {
  const version = JSON.parse(read("installer/package.json")).version;
  const server = JSON.parse(read("server.json"));
  for (const v of [server.version, server.packages[0].version, JSON.parse(read("plugin/.claude-plugin/plugin.json")).version, JSON.parse(read("app/src-tauri/tauri.conf.json")).version]) expect(v).toBe(version);
});

it("the registry's description fits", () => {
  expect(JSON.parse(read("server.json")).description.length).toBeLessThanOrEqual(100);
});
