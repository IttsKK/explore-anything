/**
 * Whether it keeps saying the same way to turn, with someone who doesn't turn it neatly (sway.ts).
 * Counts what's said out loud, held back as the window holds it.
 * node --experimental-strip-types test/sway.bench.mts [first seed] [how many]
 */
import { sway } from "./sway.ts";

const [from = 1, many = 6] = process.argv.slice(2).map(Number);
const all = { broke: 0, sideways: 0, changes: 0, right: 0, wrong: 0, asked: 0, stuck: 0, time: 0 };
for (let n = from; n < from + many; n++) {
  const { how, seconds, broke, sideways, heard } = sway(n);
  all[how]++; all.broke += broke; all.sideways += sideways; all.changes += heard.filter((h) => h !== "<<").length; all.time += seconds;
  console.log(`${n} ${how} ${seconds.toFixed(1)}s broke ${broke}  ${heard.join(" ")}`);
}
console.log("TOTAL", JSON.stringify(all));
