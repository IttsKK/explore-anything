import { applyMove, COLOUR, type Cube, type Face } from "./cube.ts";

/** What a move looks like to someone holding the cube, front towards them. */
const WORDS: Record<string, [string, string, string]> = {
  R: ["Right side up", "Right side down", "Right side, half turn"],
  L: ["Left side down", "Left side up", "Left side, half turn"],
  U: ["Top to the left", "Top to the right", "Top, half turn"],
  D: ["Bottom to the right", "Bottom to the left", "Bottom, half turn"],
  F: ["Front clockwise", "Front counterclockwise", "Front, half turn"],
  B: ["Back: its top goes left", "Back: its top goes right", "Back, half turn"],
  r: ["Right two layers up", "Right two layers down", "Right two layers, half turn"],
  l: ["Left two layers down", "Left two layers up", "Left two layers, half turn"],
  u: ["Top two layers to the left", "Top two layers to the right", "Top two layers, half turn"],
  d: ["Bottom two layers to the right", "Bottom two layers to the left", "Bottom two layers, half turn"],
  f: ["Front two layers clockwise", "Front two layers counterclockwise", "Front two layers, half turn"],
  b: ["Back two layers: top goes left", "Back two layers: top goes right", "Back two layers, half turn"],
  M: ["Middle slice down", "Middle slice up", "Middle slice, half turn"],
  E: ["Middle row to the right", "Middle row to the left", "Middle row, half turn"],
  S: ["Slice behind the front, clockwise", "Slice behind the front, counterclockwise", "Slice behind the front, half turn"],
  x: ["Tip the whole cube back", "Tip the whole cube towards you", "Tip the whole cube over, front to back"],
  y: ["Turn the whole cube to the left", "Turn the whole cube to the right", "Turn the whole cube halfway round"],
  z: ["Roll the whole cube to the right", "Roll the whole cube to the left", "Roll the whole cube upside down"],
};
export const say = (move: string): string => WORDS[move[0]!]![move.endsWith("2") ? 2 : move.endsWith("'") ? 1 : 0];
/** The same on this very cube. Turning all of it, they're told what they'll see after: without that, half a turn and a full one sound alike. */
export function sayOn(move: string, cube: Cube): string {
  if (!isWhole(move)) return say(move);
  const c = COLOUR[applyMove(cube, move)[move[0] === "z" ? 4 : 22] as Face];
  return c ? `${say(move)}, so ${c} ${move[0] === "z" ? "is on top" : "faces you"}` : say(move);
}
/** The one to make next, after one that wasn't it. */
export const notThat = (next: string, cube: Cube): string => { const t = sayOn(next, cube); return `Not that one. Next: ${t[0]!.toLowerCase()}${t.slice(1)}.`; };
export const isWhole = (move: string): boolean => "xyz".includes(move[0]!);
