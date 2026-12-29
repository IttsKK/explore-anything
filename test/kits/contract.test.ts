import { createWorkspace, Registry, writeStep } from "@explore/engine";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { examplesOf, findKits, LEGACY, ROOT, sourcesOf, type Lesson } from "./find.ts";
import { colourFields, exampleProblems, hygiene, undescribed, wrongDefaults } from "./rules.ts";

/**
 * The kit contract: every kit under kits/ passes these, with nothing written
 * for it here. A new kit is picked up by being there. See docs/kits/.
 */
const kits = await findKits();
const registry = new Registry(kits.map((k) => k.manifest));
const server = readFileSync(join(ROOT, "server/src/kits.ts"), "utf8");

/** Writes a lesson step by step, as the AI would; returns every issue and warning. */
function play(lesson: Lesson): string[] {
  let ws = createWorkspace(lesson.title, lesson.plan);
  const out: string[] = [];
  lesson.steps.forEach((step, i) => {
    try {
      const res = writeStep(ws, ws.plan[i]!.id, step, registry);
      ws = res.workspace;
      out.push(...res.warnings.map((w) => `step ${i + 1} warning: ${w}`));
    } catch (e) {
      const err = e as { message: string; issues?: string[] };
      out.push(`step ${i + 1}: ${err.message}${err.issues?.length ? `\n  ${err.issues.join("\n  ")}` : ""}`);
    }
  });
  if (lesson.steps.length !== lesson.plan.length) out.push(`plan has ${lesson.plan.length} steps but ${lesson.steps.length} are written`);
  return out;
}

const kindsIn = (lesson: Lesson) => new Set(JSON.stringify(lesson.steps).match(/"kind":\s*"[\w-]+\.[\w-]+"/g)?.map((m) => m.split('"')[3]!) ?? []);

describe.each(kits)("kit $id", (kit) => {
  const { manifest } = kit;
  const legacy = LEGACY[kit.id];

  it("has a manifest the AI can choose from", () => {
    expect(manifest.id).toBe(kit.id);
    expect(manifest.goodFor.length, "goodFor: at least three uses").toBeGreaterThanOrEqual(3);
    expect(manifest.components.length).toBeGreaterThan(0);
  });

  it.skipIf(legacy)("tells the AI how to teach with it (teaching tips)", () => {
    expect(manifest.teaching?.length ?? 0, "teaching: at least one tip").toBeGreaterThan(0);
  });

  it("is registered with the MCP server", () => {
    expect(server, `run node scripts/register-kit.mjs ${kit.id}`).toContain(`@explore/kit-${kit.id}"`);
  });

  it.skipIf(legacy && !legacy.spec)("has a spec (docs/kits/spec-template.md)", () => {
    expect(existsSync(join(kit.dir, "SPEC.md"))).toBe(true);
  });

  for (const c of manifest.components) {
    describe(`${kit.id}.${c.type}`, () => {
      it("has a valid example and working defaults", () => expect(exampleProblems(c)).toEqual([]));
      it.skipIf(legacy && !legacy.described)("describes every field for the AI", () => expect(undescribed(c)).toEqual([]));
      it("says the defaults it really has", () => expect(wrongDefaults(c)).toEqual([]));
      it("takes tones, not colours", () => expect(colourFields(c)).toEqual([]));
    });
  }

  it("keeps files small and colours in the theme", () => expect(hygiene(sourcesOf(kit))).toEqual([]));

  // Captured generated steps replay under the same rules without shipping as templates.
  const dir = join(ROOT, "test/kits/trials", kit.id);
  const trials: Lesson[] = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith(".json")).map(f =>
    JSON.parse(readFileSync(join(dir, f), "utf8"))) : [];
  const lessons = examplesOf(kit);
  it.skipIf(legacy)("has at least two example lessons", () => expect(lessons.length).toBeGreaterThanOrEqual(2));
  it.skipIf(legacy)("exercises every component in examples or captured trials", () => {
    const used = new Set([...lessons, ...trials].flatMap((l) => [...kindsIn(l)]));
    expect(manifest.components.map((c) => `${kit.id}.${c.type}`).filter((k) => !used.has(k))).toEqual([]);
  });
  for (const lesson of [...lessons, ...trials]) {
    it(`example "${lesson.title}" writes with no issues or warnings`, () => expect(play(lesson)).toEqual([]));
  }
});
