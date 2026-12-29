import { createWorkspace, Registry, writeStep } from "@explore/engine";
import type { StepDraft } from "@explore/protocol";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findKits, ROOT } from "./kits/find.ts";

/** The example figure sets (docs/figures) write as figures, with no issues or warnings. */
const kits = await findKits();
const registry = new Registry(kits.map((k) => k.manifest));
const dir = join(ROOT, "docs/figures");
const sets = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ file: f, ...(JSON.parse(readFileSync(join(dir, f), "utf8")) as { title: string; figures?: boolean; plan: string[]; steps: StepDraft[] }) }));

describe.each(sets)("figure set $file", (set) => {
  it("is marked as figures and writes cleanly", () => {
    expect(set.figures).toBe(true);
    let ws = createWorkspace(set.title, set.plan, { figures: true });
    const out: string[] = [];
    set.steps.forEach((step, i) => {
      try {
        const res = writeStep(ws, ws.plan[i]!.id, step, registry);
        ws = res.workspace;
        out.push(...res.warnings.map((w) => `figure ${i + 1} warning: ${w}`));
      } catch (e) {
        const err = e as { message: string; issues?: string[] };
        out.push(`figure ${i + 1}: ${err.message}\n  ${(err.issues ?? []).join("\n  ")}`);
      }
    });
    expect(set.steps.length).toBe(set.plan.length);
    expect(out).toEqual([]);
  });
});
