// Compare two reviewed coverage runs without generating another lesson.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DIMENSIONS = ["relevance", "legibility", "truth", "interaction", "teaching"];
const [baselineFile, candidateFile] = process.argv.slice(2);
if (!baselineFile || !candidateFile) {
  throw new Error("Usage: node scripts/coverage-compare.mjs baseline-review.json candidate-review.json");
}

function readReview(file) {
  const review = JSON.parse(readFileSync(file, "utf8"));
  if (!review.report || !review.fingerprint || !review.scores) throw new Error(`${file}: missing report, fingerprint or scores`);
  const report = JSON.parse(readFileSync(resolve(dirname(file), review.report), "utf8"));
  if (report.stale || report.fingerprint !== review.fingerprint || report.attempted !== report.expected) {
    throw new Error(`${file}: review requires a complete report with the matching input fingerprint`);
  }
  const outcomes = new Map();
  for (const result of report.results) {
    const assessment = review.scores[result.id];
    if (!result.complete || !result.sheet) {
      outcomes.set(result.id, { pass: false, note: result.error ?? "Incomplete lesson or missing contact sheet" });
      continue;
    }
    if (!assessment || typeof assessment.note !== "string" || !assessment.note.trim() ||
        DIMENSIONS.some((dimension) => ![0, 1, 2].includes(assessment[dimension]))) {
      throw new Error(`${file}: ${result.id} requires five scores (0–2) and a note grounded in the lesson`);
    }
    const scores = DIMENSIONS.map((dimension) => assessment[dimension]);
    const pass = assessment.truth === 2 && scores.every((score) => score > 0) && scores.reduce((sum, score) => sum + score, 0) >= 8;
    outcomes.set(result.id, { pass, note: assessment.note });
  }
  if (!outcomes.size || outcomes.size !== report.expected) throw new Error(`${file}: missing or duplicated results`);
  return outcomes;
}

const baseline = readReview(baselineFile);
const candidate = readReview(candidateFile);
let regressions = 0;
for (const [id, before] of baseline) {
  if (!candidate.has(id)) continue; // candidate can be a targeted run
  const after = candidate.get(id);
  if (before.pass && !after.pass) {
    regressions++;
    console.log(`✗ ${id}: ${after.note}`);
  } else if (!before.pass && after.pass) {
    console.log(`✓ ${id}: ${after.note}`);
  }
}
const common = [...candidate.keys()].filter((id) => baseline.has(id)).length;
if (common === 0) throw new Error("No shared question IDs to compare.");
const passes = [...candidate.values()].filter((result) => result.pass).length;
console.log(`${passes}/${candidate.size} candidate lessons passed. ${regressions} regressions across ${common} shared questions.`);
process.exitCode = regressions ? 1 : 0;
