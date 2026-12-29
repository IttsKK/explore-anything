// Checks lesson files and shows kits the way the AI sees them.
//
//   node scripts/lesson.mjs check <lesson.json>...   writes each lesson step by step, as the AI
//                                                    would; prints every issue and warning
//        [--concept <kit>]                           with that kit's concept stand-in (idea/kit.json)
//   node scripts/lesson.mjs describe [kit or kind]... what list_kits returns (all kits: the summary
//                                                    plus the instructions the AI gets on connecting)
//
// A lesson file is { title, plan: [step titles], steps: [step content, as write_step takes it] }.
// Prototype lessons (kits/<kit>/idea/lessons, proto.frame) are checked like any other: the
// prototype kit is known here, as in the dev lesson window. A lesson that uses a kit only
// planned so far (a fresh lesson written with the concept, or --concept) gets the concept's
// stand-in kit, read from kits/<kit>/idea/kit.json. Exits 1 if any lesson has an issue or warning.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadEngine, ROOT } from "./lib/engine.mjs";
import { fakedProbes } from "./lib/lesson-checks.mjs";

const [command, ...rest] = process.argv.slice(2);
const flagAt = rest.indexOf("--concept");
const forced = flagAt >= 0 ? rest[flagAt + 1] : undefined;
const args = rest.filter((_, i) => flagAt < 0 || (i !== flagAt && i !== flagAt + 1));
const { engine, kits, instructions, proto, conceptKit } = await loadEngine({ dev: command === "check" });

if (command === "describe") {
  if (!args.length) {
    console.log(instructions(kits, { presentation: "open" }));
    console.log(JSON.stringify(engine.describeKits(kits, "summary"), null, 2));
  } else console.log(JSON.stringify(engine.describeKits(kits, "full", args), null, 2));
} else if (command === "check") {
  let bad = 0;
  for (const file of args) {
    const lesson = JSON.parse(readFileSync(file, "utf8"));
    let problems;
    try {
      problems = [...check(lesson, registryFor(lesson, file)), ...fakedProbes(lesson)];
    } catch (e) {
      problems = [e.message];
    }
    bad += problems.length;
    console.log(problems.length ? `✗ ${file}\n  ${problems.join("\n  ")}` : `✓ ${file}`);
  }
  process.exit(bad ? 1 : 0);
} else {
  console.log("Usage: node scripts/lesson.mjs check [--concept <kit>] <lesson.json>... | describe [kit]...");
  process.exit(1);
}

/**
 * The kits a lesson is written with: every built kit and the prototype kit; and for a kit at
 * the concept stage, its stand-in, when it isn't built yet, when a fresh lesson under it was
 * written with the concept, or when asked (--concept).
 */
function registryFor(lesson, file) {
  const used = new Set([...JSON.stringify(lesson).matchAll(/"kind":\s*"([a-z][a-z0-9]*)\./g)].map((m) => m[1]));
  const own = resolve(file).match(/\/kits\/([^/]+)\/(idea|review)\//)?.[1];
  const concepts = [...used].filter((id) => id !== "proto" && existsSync(join(ROOT, "kits", id, "idea", "kit.json")) && (id === forced || !kits.some((k) => k.id === id) || (id === own && lesson.fresh?.concept)));
  if (forced && !concepts.includes(forced)) concepts.push(forced);
  const stand = concepts.map((id) => {
    const at = join(ROOT, "kits", id, "idea", "kit.json");
    if (!existsSync(at)) throw new Error(`--concept ${id}: there's no kits/${id}/idea/kit.json`);
    return conceptKit(id, JSON.parse(readFileSync(at, "utf8")));
  });
  return new engine.Registry([...kits.filter((k) => !concepts.includes(k.id)), proto, ...stand]);
}

function check(lesson, registry) {
  const out = [];
  let ws = engine.createWorkspace(lesson.title, lesson.plan, { figures: !!lesson.figures });
  if (lesson.steps.length !== lesson.plan.length) out.push(`plan has ${lesson.plan.length} steps but ${lesson.steps.length} are written`);
  lesson.steps.forEach((step, i) => {
    try {
      const res = engine.writeStep(ws, ws.plan[i].id, step, registry);
      ws = res.workspace;
      out.push(...res.warnings.map((w) => `step ${i + 1} warning: ${w}`));
    } catch (e) {
      out.push(`step ${i + 1}: ${e.message}${e.issues?.length ? `\n    ${e.issues.join("\n    ")}` : ""}`);
    }
  });
  return out;
}
