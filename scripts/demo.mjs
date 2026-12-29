// Only the learner's question is sent. No previous lesson, grading criteria or recipes.
import { readFileSync } from "node:fs";
const { questions } = JSON.parse(readFileSync(new URL("../docs/kits/demos.json", import.meta.url)));
const args = process.argv.slice(2).filter(arg => arg !== "--");
const selected = questions.find(q => q.id === args[0]);
if (!selected || args.length !== 1) {
  for (const q of questions) console.log(`pnpm demo ${q.id}  —  ${q.question}`);
  if (args.length) process.exitCode = 1;
} else {
  console.log(selected.question);
  process.env.EXPLORE_SHARED_ONLY = "components";
  process.argv.splice(2, Infinity, selected.question);
  await import("./ask.mjs");
}
