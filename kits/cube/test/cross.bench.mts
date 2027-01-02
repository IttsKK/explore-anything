/**
 * Scanning a cube with its white cross done and the rest mixed, as F2L lessons ask for, with no lines between squares:
 * the cross is one plus-shaped patch. node --experimental-strip-types test/cross.bench.mts [first seed] [how many] [1: no lines]
 */
import { applyMoves, holdFor, SOLVED, type Cube } from "../src/model/cube.ts";
import { learn } from "../src/model/learn.ts";
import { scan } from "./learner.ts";

const [from = 1, many = 4, seamless = 1] = process.argv.slice(2).map(Number);
const TURNS = ["U", "R", "F", "D", "L", "B"].flatMap((f) => [f, `${f}'`, `${f}2`]);
/** Mixed up, then only its white cross done: what someone brings to an F2L lesson. */
const crossed = (random: () => number): Cube => {
  const held = applyMoves(SOLVED, holdFor(SOLVED, "D", "F"));
  const cube = applyMoves(held, Array.from({ length: 25 }, () => TURNS[Math.floor(random() * 18)]!));
  const done = applyMoves(cube, learn(cube, "pairs").filter((p) => p.stage === 1).flatMap((p) => p.moves));
  return applyMoves(done, holdFor(done, "U", "F"));
};
let [right, wrong, rest] = [0, 0, 0];
for (let n = from; n < from + many; n++) {
  const { cube, look, at, said } = scan(n * 7919, crossed, 260, seamless > 0);
  const how = !look.reading ? "stuck" : look.reading.cube !== cube ? (look.sure ? "WRONG" : "asks") : look.sure ? "right" : "asks, right so far";
  if (how === "right") right++; else if (how === "WRONG") wrong++; else rest++;
  // The sides it never finished, as they really are.
  const missed = look.wish.do === "turn" ? look.wish.left : look.wish.do === "hold" ? [look.wish.face] : [];
  if (!look.reading) for (const f of missed) { const i = "URFDLB".indexOf(f) * 9; console.log(`   ${f}: ${[0, 3, 6].map((r) => cube.slice(i + r, i + r + 3)).join(" / ")}`); }
  console.log(`${n}: ${how} after ${(at * 0.08).toFixed(1)} s  ${said.join(", ")}`);
}
console.log(`${right} right, ${wrong} wrong, ${rest} not finished, of ${many}`);
