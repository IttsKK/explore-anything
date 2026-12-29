import { COLOUR, FACES, type Face } from "../model/cube.ts";
import type { Picture } from "./picture.ts";
import type { Wish } from "./reader.ts";

export interface Words { title: string; more: string }

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const named = (left: Face[]) => list(FACES.filter((f) => left.includes(f)).map((f) => COLOUR[f]));

/** The camera's right is the learner's left, so the edge on its right comes round when they turn it to their right. */
const TURN = ["Tip the top towards the camera", "Turn it to your right", "Tip the bottom up to the camera", "Turn it to your left"];

/** What to say for what would help most. */
export function words(w: Wish): Words {
  if (w.do === "show") return { title: "Hold one side up to the camera", more: "Any side, any way up, close enough to fill about half the picture. Keep it in one hand by the edges." };
  if (w.do === "hold") return w.hidden ? { title: "Move your fingers a little", more: `${w.hidden === 1 ? "A square" : `${w.hidden} squares`} on the ${COLOUR[w.face]} side can't be seen.` } : { title: "Hold it there", more: `Reading the ${COLOUR[w.face]} side.` };
  if (w.do === "two") return { title: "Tilt it so two sides show", more: "The sides would fit together two ways. Seeing where two of them meet settles it." };
  if (w.do === "wait") return { title: "That's all six", more: "Fitting them together." };
  // The same words for one side or two, so they stay put for as long as they're turning it the same way.
  const how = TURN[w.way.edge]!;
  const round = w.way.to && w.way.twice ? `Keep going, two sides round, until ${COLOUR[w.way.to]} faces the camera.` : "";
  if (w.again) return { title: how, more: `Show the ${COLOUR[w.again]} side again. It didn't fit with the others, so one of its squares was probably misread.` };
  return { title: how, more: round ? `${round}${w.left.length > 1 ? ` ${w.left.length} still to see.` : ""}` : w.way.to && w.left.length > 1 ? `The ${COLOUR[w.way.to]} side comes round next. ${w.left.length} still to see.` : w.left.length === 1 ? `Just the ${named(w.left)} side to go.` : `Got the ${COLOUR[w.from]} side. Still to see: ${named(w.left)}.` };
}
/** When it has lost the cube. */
export function lost(pic: Picture, begun: boolean): Words {
  if (dark(pic)) return { title: "It's too dark to see", more: "Face a lamp or a window." };
  return begun ? { title: "Bring it back into the picture", more: "Hold one side towards the camera, a little closer. Nothing you've shown is lost." } : { title: "Hold it a little closer", more: "One side towards the camera, filling about half the picture, with your fingers on the edges." };
}
function dark({ data }: Picture): boolean {
  let [sum, n] = [0, 0];
  for (let i = 0; i < data.length; i += 4 * 97) { sum += data[i]! + data[i + 1]! + data[i + 2]!; n += 3; }
  return sum / n < 42;
}
