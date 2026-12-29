import { FACES, type Face } from "../model/cube.ts";
import type { Known, Link } from "./memory.ts";
import { MEETS } from "./solve.ts";

/** An edge of a side as the camera sees it: 0 top, 1 right, 2 bottom, 3 left. The camera's right is the learner's left. */
export type Edge = 0 | 1 | 2 | 3;
export interface Way {
  /** The edge of the side in front that has to come round to face the camera. */
  edge: Edge;
  /** The side that comes with it, when that's known. */
  to?: Face;
  /** It's right round the back: two of these. */
  twice: boolean;
}

/** What's round each edge of this side as it's held now. One edge seen meeting another side is enough to know the rest. */
export function around(face: Face, k: Known, turns: number, links: Link[], named: Partial<Record<Face, Known>>): Face[] | undefined {
  const f = FACES.indexOf(face);
  const votes = [0, 0, 0, 0];
  for (const l of links) {
    const [edge, other] = l.a === k ? [l.edgeA, l.b] : l.b === k ? [l.edgeB, l.a] : [];
    const g = other ? FACES.findIndex((x) => named[x] === other) : -1;
    if (edge === undefined || g < 0) continue;
    for (let r = 0; r < 4; r++) if (MEETS[f]![(edge + r) % 4]![0] === g) votes[r]! += l.seen;
  }
  const most = Math.max(...votes);
  if (most < 2) return undefined;
  const r = votes.indexOf(most);
  return [0, 1, 2, 3].map((e) => FACES[MEETS[f]![(e + turns + r) % 4]![0]]!);
}

const OPPOSITE: Record<Face, Face> = { U: "D", D: "U", R: "L", L: "R", F: "B", B: "F" };
/** The way to this side from the one in front. Right round the back can be reached either way, so it carries on as it was going. */
export function routeTo(face: Face, to: Face, round: Face[] | undefined, going: Edge): Way {
  const edge = round?.indexOf(to) ?? -1;
  return edge >= 0 ? { edge: edge as Edge, to, twice: false } : { edge: going, to, twice: to === OPPOSITE[face] };
}
/**
 * Which side to go for next: the first one still needed on the way it was going, even if that's round the back,
 * so nobody is sent back the way they came while there's something ahead. Then sideways before up or down.
 */
export function wayTo(face: Face, wanted: Face[], round: Face[] | undefined, going: Edge): Way {
  const back = ((going + 2) % 4) as Edge;
  // Not knowing what's where, only top and bottom left means tipping it.
  if (!round) return { edge: wanted.length === 2 && wanted[0] === OPPOSITE[wanted[1]!] && going % 2 ? 0 : going, twice: wanted.length === 1 && wanted[0] === OPPOSITE[face] };
  if (wanted.includes(round[going]!)) return routeTo(face, round[going]!, round, going);
  if (wanted.includes(OPPOSITE[face]) && (going % 2 || wanted.length === 1)) return routeTo(face, OPPOSITE[face], round, going);
  for (const edge of [1, 0, 2, 3] as Edge[]) if (edge !== back && wanted.includes(round[edge]!)) return routeTo(face, round[edge]!, round, going);
  return routeTo(face, wanted.includes(OPPOSITE[face]) ? OPPOSITE[face] : round[back]!, round, going);
}
