/**
 * How well scanning works on a pretend webcam, with someone who follows what it says:
 * node --experimental-strip-types test/scan.bench.mts [first seed] [how many] [turns to scramble: 25, or 0 for solved] [looks] [1 for a cube with no lines]
 * Half white, warm or dim light, with and without stickers, 26 to 48 cm away. About 6 seconds a cube.
 */
import { scan } from "./learner.ts";

const [from = 1, many = 4, turns = 25, looks = 260, seamless = 0] = process.argv.slice(2).map(Number);
let [right, asked, wrong, stuck] = [0, 0, 0, 0];
for (let n = 0; n < many; n++) {
  const { cube, look, at, said, light, stickerless } = scan((from + n) * 7919, turns, looks, seamless > 0);
  const got = look.reading;
  const how = !got ? "stuck" : got.cube !== cube ? (look.sure ? "WRONG" : "asks, wrong so far") : look.sure ? "right" : "asks, right so far";
  if (!got) stuck++; else if (!look.sure) asked++; else if (got.cube === cube) right++; else wrong++;
  console.log(`${from + n} ${stickerless ? "stickerless" : "stickers"} ${light.join()}: ${how} after ${(at * 0.08).toFixed(1)} s  ${said.join(", ")}`);
}
console.log(`${right} right, ${asked} asked, ${wrong} wrong, ${stuck} stuck, of ${many}`);
