import { applyMoves, SOLVED, type Cube } from "../src/model/cube.ts";
import { Reader, type Look, type Wish } from "../src/scan/reader.ts";
import { guide, nudge, type Pose } from "./pose.ts";
import { film } from "./webcam.ts";

const FLAT: Pose["turn"] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const MOVES = ["U", "R", "F", "D", "L", "B"].flatMap((f) => [f, f + "'", f + "2"]);
const LIGHTS = [[1, 0.97, 0.9], [1, 0.82, 0.58], [0.55, 0.53, 0.5]];

/** Someone who holds a cube up and turns it the way the window says, a little late and a little off. */
export function scan(seed: number, scrambled: number | ((random: () => number) => Cube) = 25, frames = 260, seamless = false): { cube: Cube; look: Look; at: number; said: string[]; light: number[]; stickerless: boolean } {
  for (let i = 0; i < 20; i++) seed = (seed * 16807) % 2147483647;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const off = (s: number) => (random() + random() - 1) * s;
  const cube = typeof scrambled === "function" ? scrambled(random) : applyMoves(SOLVED, Array.from({ length: scrambled }, () => MOVES[Math.floor(random() * 18)]!));
  const [light, stickerless] = [LIGHTS[Math.floor(random() * 3)]!, random() < 0.5];
  const room = { light, stickerless: stickerless || seamless, seamless, noise: 12, shine: 0.3, scene: 1 + Math.floor(random() * 1e9), random, fingers: Array.from({ length: 3 }, () => [random() < 0.5 ? -1.5 : 1.5, off(1.2), random() < 0.5 ? -1.5 : 1.5, 0.5]) };
  let pose = nudge({ ...guide((26 + random() * 22) / 1.9, 1.8), turn: FLAT }, 0.15 + off(0.2), 0.2 + off(0.2), off(0.3), 0, 0, 1);
  const reader = new Reader();
  const said: string[] = [];
  /** What's left of the turn under way, sideways and up, and looks until they act on what it says. */
  let [ry, rx, steps, slow] = [0, 0, 0, 5];
  let look!: Look;
  for (let f = 0; f < frames; f++) {
    const turning = steps > 0;
    const next = nudge(pose, (turning ? rx / steps : 0) + off(0.02), (turning ? ry / steps : 0) + off(0.02), off(0.03), off(0.006), off(0.006), 1);
    if (turning) { ry -= ry / steps; rx -= rx / steps; steps--; }
    look = reader.look(film(cube, pose, next, room), f * 80);
    pose = next;
    const word = words(look.wish);
    if (word !== said.at(-1)) { said.push(word); slow = 4; }
    if (look.reading) return { cube, look, at: f, said, light, stickerless };
    if (steps || --slow > 0) continue;
    const w = look.wish;
    if (w.do === "turn") {
      const by = (Math.PI / 2) * (w.way.twice ? 2 : 1);
      [ry, rx, steps] = [w.way.edge === 1 ? -by : w.way.edge === 3 ? by : 0, w.way.edge === 0 ? by : w.way.edge === 2 ? -by : 0, 11 * (w.way.twice ? 2 : 1)];
      slow = 4;
    } else if (w.do === "two") [ry, steps, slow] = [0.7, 8, 12];
  }
  return { cube, look, at: frames, said, light, stickerless };
}
const words = (w: Wish) => (w.do === "turn" ? `${w.from}>${"^<v>"[w.way.edge]}${w.way.twice ? "2" : ""}${w.way.to ?? "?"}${w.again ? " again" : ""}` : w.do === "hold" ? `hold ${w.face}` : w.do);
