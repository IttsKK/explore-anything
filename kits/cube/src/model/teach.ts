import { applyMoves, CORNERS, EDGES, FACES, holdFor, inverse, parseMoves, SOLVED, SPOTS, type Cube } from "./cube.ts";
import { lookAt, others, whereIs } from "./explain.ts";
import { already } from "./legs.ts";
import { stepsFor, type Steps } from "./steps.ts";
import { pieceOf, type Task } from "./task.ts";

/** One thing shown before they try it: a picture, or a few turns, with what's going on. */
export interface Beat {
  title: string;
  say: string;
  /** Where the cube is before this beat's turns. Only the squares it's about have their colours. */
  cube: Cube;
  moves: string[];
  /** Squares to point out. */
  find?: number[];
  /** Seen from below, where the white side is. */
  under?: boolean;
  /** Quarter turns of the picture that bring another side to the front, when what it's about is round there. */
  round?: number;
  /** The stage's steps, listed. */
  how?: Steps;
  /** The picture only turns to show where it is, then goes back to how they hold theirs: left turned, they'd turn theirs to match. */
  peek?: boolean;
}

/** Held the way every stage is: yellow up, green in front. So white is underneath, orange on the right. */
const HOME = applyMoves(SOLVED, holdFor(SOLVED, "D", "F"));
const U = FACES[0];
type Pick = (i: number) => boolean;
const level = (i: number) => SPOTS[i]!.at[1];
const parts = (i: number) => SPOTS[i]!.at.filter(Boolean).length;
const middle: Pick = (i) => i % 9 === 4;
/** Only these squares keep their colours. */
const only = (...picks: Pick[]): Cube => [...HOME].map((c, i) => (middle(i) || picks.some((p) => p(i)) ? c : "?")).join("");
const whiteEdges: Pick = (i) => level(i) === -1 && parts(i) === 2;
const whiteSide: Pick = (i) => level(i) === -1;
const twoLayers: Pick = (i) => level(i) < 1;
const yellowTops: Pick = (i) => SPOTS[i]!.face === U && parts(i) === 2;
const topEdges: Pick = (i) => level(i) === 1 && parts(i) === 2;
const all: Pick = () => true;
/** The squares of the piece at these sides now, by the colours it has. */
const piece = (cube: Cube, colours: string): number[] => (colours.length === 3 ? CORNERS : EDGES).find((at) => [...colours].every((c) => at.some((i) => cube[i] === c)) && at.every((i) => cube[i] !== "?")) ?? [];

type Step = [title: string, say: string, moves: string];
/** Turns that end with everything home, shown in steps from where they start. */
function shown(end: Cube, about: string, first: Omit<Beat, "cube" | "moves" | "find">, steps: Step[]): Beat[] {
  const moves = steps.map((s) => parseMoves(s[2]));
  let cube = applyMoves(end, inverse(moves.flat()));
  const find = () => (about ? { find: piece(cube, about) } : {});
  const out: Beat[] = [{ ...first, cube, moves: [], ...find() }];
  steps.forEach(([title, say], i) => { out.push({ title, say, cube, moves: moves[i]!, ...find() }); cube = applyMoves(cube, moves[i]!); });
  return out;
}
const goal = (title: string, say: string, cube: Cube, under = false): Beat => ({ title, say, cube, moves: [], ...(under && { under }) });

const LESSONS: Record<string, () => Beat[]> = {
  "White cross": () => {
    const end = only(whiteEdges);
    return [
      goal("The goal: a white cross", "Four white edges round the white middle. Each one's other colour has to touch the middle it matches, too. That's the half people miss.", end, true),
      ...shown(end, "UF", { title: "Middles never move", say: "So they tell you where everything goes. This edge is white and green, so its place is underneath, between the white middle and the green one." }, [
        ["Line it up", "Turn the top until its green side meets the green middle.", "U"],
        ["Swing it down", "Two turns of that side, and white lands underneath.", "F2"],
      ]),
      ...shown(end, "UF", { title: "If white faces you", say: "Swinging this one down would put green underneath and white on the side. So it goes round by the side instead." }, [
        ["Put it at the side", "Turn the top to move it over the right side, then bring it down into the middle layer.", "U' R'"],
        ["Turn it in", "Now the front takes it to the bottom, the right way round.", "F"],
        ["Tidy up", "Put the right side back, so whatever was there isn't lost.", "R"],
      ]),
    ];
  },
  "White corners": () => {
    const end = only(whiteSide);
    return [
      goal("The goal: the whole white side", "Four corners join your cross. Each is white and two other colours, and both of those have to match the middles beside it.", end, true),
      ...shown(end, "UFL", { title: "Find its gap", say: "This corner is white, green and orange, so it goes in the gap between the green and orange middles." }, [
        ["Bring it over its gap", "Turn the top until the corner is right above, at the front right.", "U"],
        ["Lift the gap up", "The right side goes up, and brings the gap to the top.", "R"],
        ["Slide the corner over it", "The top turns, and the corner moves in.", "U"],
        ["Take it down", "The right side goes back, with the corner in it.", "R'"],
        ["Put the top back", "That's the fourth turn. Your hands will soon do the four as one.", "U'"],
      ]),
      goal("If it goes in twisted", "Do the same four turns again. They lift it out and put it back a third of a turn round, so after a few goes it drops in the right way up.", end),
    ];
  },
  "Middle layer": () => {
    const end = only(twoLayers);
    return [
      goal("The goal: two layers done", "Four edges go in the middle layer. They're the ones with no yellow on them.", end),
      ...shown(end, "FL", { title: "Which way does it go?", say: "This edge's front is green, so it's lined up with the green middle. Its top is orange, and orange is on the right: that's where it goes." }, [
        ["Turn it away first", "It feels backwards, but it clears the way.", "U"],
        ["Lift the corner out", "The white corner below the gap comes up and meets its edge.", "R U' R'"],
        ["Put the two in together", "Now they go down as a pair, and your white side is whole again.", "U' F' U F"],
      ]),
      goal("Going left is the mirror", "If the top colour belongs on the left, do the same with your left hand: U' L' U L U F U' F'.", end),
    ];
  },
  "First two layers": () => {
    const end = only(twoLayers);
    return [
      goal("The goal: two layers at once", "Each gap takes a white corner and the edge that sits above it. Put in together, they save you a whole stage.", end),
      ...shown(end, "UFL", { title: "Two pieces, one gap", say: "This corner is white, green and orange. Its partner is the green and orange edge. Both go at the front right." }, [
        ["Get them side by side", "Opening and closing the gap moves them round the top until they touch, colours matching.", "R U' R'"],
        ["Move them out of the way", "They turn as one block now.", "U"],
        ["Take them down together", "Open the gap, turn the block over it, close it.", "R U' R'"],
      ]),
      goal("Your cross is safe", "Opening a gap lifts one edge of the cross, and closing it puts it back. So try things: nothing is lost if you undo it.", end),
    ];
  },
  "Yellow cross": () => {
    const end = only(twoLayers, yellowTops);
    return [
      goal("The goal: a yellow cross", "Only the tops of the four edges matter for now. Leave the corners.", end),
      ...shown(end, "", { title: "Look for a shape", say: "Two yellow edges in a line, like here: hold it left to right." }, [
        ["Turn the front", "It holds the line's place while the rest works.", "F"],
        ["Four turns you know", "The same four that put your white corners in.", "R U R' U'"],
        ["Turn the front back", "And the line is a cross.", "F'"],
      ]),
      goal("If it isn't a line", "An L, held to the back and left, takes these six turns twice. Just the middle takes them three times. Look again after each go.", end),
    ];
  },
  "Match the edges": () => {
    const end = only(twoLayers, topEdges);
    return [
      goal("The goal: sides that match", "The cross is yellow. Now each arm's other colour has to meet its own middle.", end),
      ...shown(end, "", { title: "Turn the top and look", say: "Stop where two arms match. If they're next to each other, hold them at the back and the right, like here. The other two have to swap." }, [
        ["Up, across, down", "The right side goes up and down, and the top turns between.", "R U R' U"],
        ["Once more, with a half turn", "Everything below comes back to where it was.", "R U2 R'"],
        ["Line the top up", "All four match.", "U"],
      ]),
    ];
  },
  "Place the corners": () => {
    const end = only(all);
    return [
      goal("The goal: corners in their places", "A corner is in its place when its three colours are the ones of the three sides it touches. It may still be twisted: that's the next stage.", end),
      ...shown(end, "", { title: "Find one that's right already", say: "Hold it at the front right, like here. These turns leave it alone and send the other three round." }, [
        ["The right side's turn", "Up and out.", "U R U'"],
        ["The left side's turn", "Same idea, other hand.", "L' U R'"],
        ["Bring both back", "If they aren't home yet, once more does it.", "U' L"],
      ]),
      goal("If none is right", "Do the turns once from any side. Then one will be.", end),
    ];
  },
  "Turn the corners": () => {
    const end = only(all);
    const FOUR = "R' D' R D";
    return [
      goal("The goal: a solved cube", "Every corner is in its place, and some need turning yellow up. One at a time, at the front right.", end),
      ...shown(end, "", { title: "Here, two need turning", say: "Hold one of them at the front right." }, [
        ["Four turns, twice over", "Stop as soon as its yellow is on top. The rest looks broken now. That's right: leave it.", `${FOUR} ${FOUR}`],
        ["Turn only the top", "Bring the next one to the front right. Don't turn the whole cube, or it won't come back.", "U"],
        ["The same four turns again", "Until this one's yellow is up. This time it takes four goes, and everything below comes back.", `${FOUR} ${FOUR} ${FOUR} ${FOUR}`],
        ["Line up the top", "And it's solved.", "U'"],
      ]),
    ];
  },
};

/** The two ways a corner and its edge can be ready to go in: every pair is brought to one of them. Only those two pieces have their colours. */
function ready(): Beat[] {
  const end = only(whiteEdges, (i) => SPOTS[i]!.at[0] === 1 && SPOTS[i]!.at[2] === 1 && level(i) < 1);
  return [
    { title: "Ready to go in: apart", say: "Just watch this one. The corner is above its gap with white to the side, and its edge is across the top. Opening the gap makes them meet, and they go down together.", ...from(end, "R U R'") },
    { title: "Ready to go in: touching", say: "Watch this one too. They're side by side with their colours matching, so they move as one block: open the gap, turn the block over it, close it. Every pair ends one of these two ways.", ...from(end, "R U' R'") },
  ];
}
const from = (end: Cube, turns: string) => { const moves = parseMoves(turns); const cube = applyMoves(end, inverse(moves)); return { cube, moves, find: piece(cube, "UFL") }; };

/** The steps that work for every piece of a stage, over the picture before them. */
const how = (stage: string, on: Beat): Beat => { const steps = stepsFor(stage)!; return { ...on, title: steps.title, say: "", how: steps }; };
/** Where a piece goes, by the middles it has to match. */
const GOES: Record<string, (own: string) => string> = {
  "White cross": (c) => `White has to face down, with ${c} touching the ${c} middle. Middles never move, so they're your guide.`,
  "White corners": (c) => `It goes underneath, between the ${c} middles, white facing down.`,
  "Middle layer": (c) => `No yellow on it, so it goes in the middle layer, between the ${c} middles.`,
};
/**
 * What to show before doing the first piece of a stage together, on the very cube they're holding: the goal,
 * then the real piece, where it really is. The turns after it are the plan's own.
 */
export function introFor(stage: string, cube: Cube, task: Task): Beat[] {
  const goal = LESSONS[stage]?.()[0];
  if (!goal) return [];
  // Part done already, it says so first: otherwise it looks as if the rest was skipped.
  const some = already(cube, stage);
  const first = some ? { ...goal, say: `${goal.say} ${some}` } : goal;
  const steps = how(stage, first);
  if (!task.find.length) return [first, steps];
  const before = stage === "First two layers" ? [first, ...ready(), steps] : [first, steps];
  const find = task.find.flatMap((want) => pieceOf(cube, want));
  // A pair can be on two sides at once, so the corner says where to look from.
  const { under, round } = lookAt(pieceOf(cube, task.find[0]!));
  const own = others(task.find[0]!);
  const kind = task.find[0]!.length === 3 ? "corner" : "edge";
  const white = !task.find[0]!.includes("U") ? "" : kind === "corner" ? "white, " : "white and ";
  const say = task.find.length > 1
    ? `Your ${white}${own} corner is ${whereIs(cube, task.find[0]!)}. Its partner edge is ${whereIs(cube, task.find[1]!)}. They go in together, between the ${own} middles.`
    : `This is your ${white}${own} ${kind}: ${whereIs(cube, task.find[0]!)}. ${GOES[stage]?.(own) ?? ""}`;
  const turned = under || round ? ` The picture turns to show ${task.find.length > 1 ? "them" : "it"}, then turns back. Keep yours still.` : "";
  return [...before, { title: task.find.length > 1 ? "Your first pair" : `Your first ${kind}`, say: say + turned, cube, moves: [], find, ...(under && { under }), ...(round && { round }), ...((under || round) && { peek: true }) }];
}

/** The same shown on an example, for when their own cube isn't known. */
export function lessonFor(stage: string): Beat[] {
  const [first, ...rest] = LESSONS[stage]?.() ?? [];
  return first ? [first, how(stage, first), ...rest] : [];
}
