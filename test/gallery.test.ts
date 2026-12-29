import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { fromShared, Registry } from "../engine/src/index.ts";
import { builtInKits } from "../server/src/kits.ts";

const dir = new URL("../gallery/", import.meta.url);
const registry = new Registry(builtInKits);
const ids = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "order.json").map((f) => f.slice(0, -5));

it.each(ids)("gallery/%s opens, and has its question and picture", (id) => {
  const entry = JSON.parse(readFileSync(new URL(`${id}.json`, dir), "utf8"));
  expect(entry.question).toMatch(/\w/);
  expect(id).toMatch(/^[a-z0-9-]+$/);
  expect(Object.keys(fromShared(entry.lesson, registry).steps).length).toBe(entry.lesson.steps.length);
  expect(existsSync(new URL(`${id}.jpg`, dir))).toBe(true);
});

it("orders only lessons that exist", () => {
  for (const id of JSON.parse(readFileSync(new URL("order.json", dir), "utf8"))) expect(ids).toContain(id);
});
