/** Someone who doesn't turn a cube neatly: they go part way, stop with two sides showing, drift back, and hold it at a slant. */
import { applyMoves, SOLVED } from "../src/model/cube.ts";
import { words } from "../src/scan/coach.ts";
import { Reader, type Look } from "../src/scan/reader.ts";
import { guide, nudge } from "./pose.ts";
import { film } from "./webcam.ts";


const MOVES = ["U", "R", "F", "D", "L", "B"].flatMap((f) => [f, f + "'", f + "2"]);

export type Ended = "right" | "wrong" | "asked" | "stuck";
/** One scan. `broke` counts ways to turn that changed before the side asked for was seen; `sideways`, those from left to right or back. */
export function sway(first: number): { how: Ended; seconds: number; broke: number; sideways: number; heard: string[] } {
  let seed = first * 7919;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20; i++) random();
  const off = (s: number) => (random() + random() - 1) * s;
  const cube = applyMoves(SOLVED, Array.from({ length: 25 }, () => MOVES[Math.floor(random() * 18)]!));
  const room = { light: [1, 0.97, 0.9], stickerless: random() < 0.5, seamless: false, noise: 12, shine: 0.3, scene: 1 + Math.floor(random() * 1e9), random, fingers: [] };
  let pose = nudge({ ...guide((26 + random() * 12) / 1.9, 1.8), turn: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, 0.2 + off(0.25), off(0.6), off(0.3), 0, 0, 1);
  const reader = new Reader();
  let look: Look | undefined;
  // What's said, with the same waits as the window: long enough the same, and long enough on screen to be read.
  let [said, edge, next, since, at] = ["", -1, "", 0, -1e9];
  let [ry, rx, steps, rest] = [0, 0, 0, 6];
  const heard: string[] = [];
  let [f, broke, sideways] = [0, 0, 0];
  /** What was last asked for: the side, if it was named, and the one in front then. */
  let asked: { to?: string; from: string } | undefined;
  for (; f < 420; f++) {
    const now = f * 80;
    const then = nudge(pose, (steps ? rx / steps : 0) + off(0.03), (steps ? ry / steps : 0) + off(0.03), off(0.03), off(0.006), off(0.006), 1);
    if (steps) { ry -= ry / steps; rx -= rx / steps; steps--; }
    look = reader.look(film(cube, pose, then, room), now);
    pose = then;
    if (look.reading) break;
    const w = look.wish;
    const title = words(w).title;
    if (title !== next) [next, since] = [title, now];
    if (title !== said && (look.took.length || (now - since > 500 && now - at > 1400))) {
      [said, at] = [title, now];
      const e = w.do === "turn" ? w.way.edge : -1;
      if (w.do === "turn") {
        // Told to go another way before the side it asked for has been seen.
        if (asked && edge >= 0 && e !== edge && (asked.to ? w.left.includes(asked.to as never) : asked.from === w.from)) { broke++; heard.push("<<"); if (e % 2 && edge % 2) sideways++; }
        [edge, asked] = [e, { from: w.from, ...(w.way.to && { to: w.way.to }) }];
      }
      heard.push(w.do === "turn" ? `${f}:${w.from}${"^<v>"[e]}${w.way.twice ? "2" : ""}${w.way.to ?? "?"}` : `${f}:${w.do}`);
      if (rest > 3) rest = 3;
    }
    if (steps || --rest > 0) continue;
    // They do what was said last, not what's true now: most of a quarter turn, some of it, or a slip back.
    if (w.do === "turn" && edge >= 0) {
      const by = (Math.PI / 2) * (random() < 0.2 ? -0.25 : 0.35 + random() * 0.8);
      [ry, rx] = [edge === 1 ? -by : edge === 3 ? by : 0, edge === 0 ? by : edge === 2 ? -by : 0];
      steps = 7 + Math.floor(random() * 9);
      rest = 3 + Math.floor(random() * 9);
    } else if (w.do === "hold" && random() < 0.3) { [ry, steps, rest] = [off(0.5), 6, 8]; } else if (w.do === "two") [ry, steps, rest] = [0.7, 8, 12];
  }
  const how = !look?.reading ? "stuck" : !look.sure ? "asked" : look.reading.cube === cube ? "right" : "wrong";
  return { how, seconds: f * 0.08, broke, sideways, heard };
}
