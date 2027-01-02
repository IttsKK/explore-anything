import { applyMoves, CORNERS, EDGES, SPOTS, type Cube } from "./cube.ts";
import { homeOf, homes, name, cap, sameSet, settled, slotCorner, slotEdge, TOP, Y, type Session } from "./task.ts";

/** Opens the front right gap, turns the top, closes it: nothing else in the first two layers is disturbed. */
const GAP = ["R U R'", "R U' R'", "R U2 R'", "F' U F", "F' U' F", "F' U2 F"].map((m) => m.split(" "));
const STEPS = [["U"], ["U'"], ["U2"], ...GAP];
/** Where a sticker at each place ends up. */
const landing = (moves: string[]) => {
  const from = applyMoves(Array.from({ length: 54 }, (_, i) => String.fromCharCode(256 + i)).join(""), moves);
  const to = new Uint8Array(54);
  for (let i = 0; i < 54; i++) to[from.charCodeAt(i) - 256] = i;
  return to;
};
const LANDS = STEPS.map(landing);

/** Where this slot's own corner and edge are now, each by one of its stickers. */
function pieces(cube: Cube): { at: [number, number]; home: [number, number]; stuck: number } {
  const homes = [slotCorner(), slotEdge()];
  const at = homes.map((home, k) => {
    const want = homeOf(cube, home);
    const place = (k ? EDGES : CORNERS).find((p) => sameSet(p.map((i) => cube[i]!), want))!;
    return place.find((i) => cube[i] === want[0])!;
  }) as [number, number];
  return { at, home: homes.map((h) => h[0]!) as [number, number], stuck: at.filter((i, k) => SPOTS[i]!.at[1] < 1 && !homes[k]!.some((h) => SPOTS[h]!.at.join() === SPOTS[i]!.at.join())).length };
}
/** Fewest turns that put the front right pair home, as whole steps: turns of the top, and the gap opened and closed. */
function pairUp(at: [number, number], home: [number, number]): string[][] {
  const goal = home.join();
  const best = new Map<string, { cost: number; from?: string; step?: number }>([[at.join(), { cost: 0 }]]);
  const open = new Map<string, [number, number]>([[at.join(), at]]);
  while (open.size) {
    const [key, now] = [...open].reduce((a, b) => (best.get(b[0])!.cost < best.get(a[0])!.cost ? b : a));
    open.delete(key);
    if (key === goal) {
      const path: string[][] = [];
      for (let k = key; best.get(k)!.from !== undefined; k = best.get(k)!.from!) path.unshift(STEPS[best.get(k)!.step!]!);
      return path;
    }
    LANDS.forEach((to, step) => {
      const then: [number, number] = [to[now[0]]!, to[now[1]]!];
      const cost = best.get(key)!.cost + STEPS[step]!.length;
      if (cost < (best.get(then.join())?.cost ?? Infinity)) { best.set(then.join(), { cost, from: key, step }); open.set(then.join(), then); }
    });
  }
  throw new Error("No way to put that pair in");
}
/** Side by side with their colours matching, so they move as one block. */
export const joined = (cube: Cube): boolean => {
  const { at } = pieces(cube);
  const [corner, edge] = [CORNERS.find((c) => c.includes(at[0]))!, EDGES.find((e) => e.includes(at[1]))!];
  return edge.every((i) => corner.some((c) => SPOTS[c]!.face === SPOTS[i]!.face && cube[c] === cube[i]));
};

/** F2L: each white corner paired with the edge that sits above it, and the two put in together. */
export function pairs(s: Session): void {
  const slotDone = (c: Cube) => settled(c, slotCorner()) && settled(c, slotEdge());
  for (let guard = 0; guard < 12; guard++) {
    const ways = Y.map((y) => ({ y, cube: applyMoves(s.cube, y) })).filter((w) => !slotDone(w.cube));
    if (!ways.length) return;
    const ready = ways.filter((w) => !pieces(w.cube).stuck).map((w) => { const { at, home } = pieces(w.cube); return { ...w, path: pairUp(at, home) }; })
      .sort((a, b) => a.y.length + a.path.flat().length - b.y.length - b.path.flat().length)[0];
    if (!ready) {
      // Every pair left has a piece stuck in another gap.
      s.task = undefined;
      // Lifting one out puts others in, so it's done the way that leaves the nearest pair fewer stuck.
      const left = (c: Cube) => Math.min(...Y.map((y) => applyMoves(c, y)).filter((x) => !slotDone(x)).map((x) => pieces(x).stuck));
      const lift = ways.flatMap((w) => TOP.flatMap((u) => GAP.map((g) => [...w.y, ...u, ...g]))).map((moves) => ({ moves, left: left(applyMoves(s.cube, moves)) })).sort((x, y) => x.left - y.left || x.moves.length - y.moves.length)[0]!;
      s.part(2, "Free a stuck piece", "A piece you need is down in the wrong gap. With that gap at front right, opening and closing it lifts the piece out to the top.", () => s.go(lift.moves));
      continue;
    }
    const pair = `${name(ready.cube[22]!)} and ${name(ready.cube[13]!)}`;
    // The last time the gap opens is when they go in; everything before gets them ready.
    const [before, last] = [[...ready.y, ...ready.path.slice(0, -1).flat()], ready.path.at(-1)!];
    const settledTop = applyMoves(s.cube, before);
    const block = joined(settledTop);
    const [corner, edge] = [slotCorner(), slotEdge()].map((p) => homeOf(ready.cube, p)) as [string[], string[]];
    s.task = { title: `${cap(pair)} pair`, say: `Get the white, ${pair} corner and the ${pair} edge on top, ready to go in. Then open the gap between the ${pair} middles and take them down together.`, find: [corner, edge], home: homes(s.cube, [corner, edge]) };
    const opens = before.some((m) => "RF".includes(m[0]!));
    s.part(2, `Find the ${pair} pair`, `It's the white corner with ${pair} on it, and the edge with the same two colours. They go in the gap at front right. ${opens ? "Opening and closing that gap moves them on the top until they're ready to go in together, and leaves the rest alone." : "Turn the top until they're ready to go in together."}`, () => s.go(before), "see");
    s.part(2, `Put the ${pair} pair in`, block ? "The corner and the edge are side by side with their colours matching, so they move as one block. Open the gap, turn the block over it, and close it." : "Watch them meet: opening the gap brings the corner and the edge side by side, the top turns them over it, and closing it takes both down.", () => s.go(last), "in");
  }
}

/**
 * Every way the front right pair can be with the rest of the first two layers done, each with the turns that get
 * there from a finished cube and the turns back. One of each: a corner on top is above its gap, and with the
 * corner down in the gap, an edge on top is at the front or the right.
 */
export function pairCases(home: Cube): { setup: string[][]; solve: string[][] }[] {
  const start = pieces(home).at;
  const seen = new Map<string, { at: [number, number]; setup: string[][] }>([[start.join(), { at: start, setup: [] }]]);
  const queue = [...seen.values()];
  for (const { at, setup } of queue) LANDS.forEach((to, k) => {
    const then: [number, number] = [to[at[0]]!, to[at[1]]!];
    if (seen.has(then.join())) return;
    const next = { at: then, setup: [...setup, STEPS[k]!] };
    seen.set(then.join(), next);
    queue.push(next);
  });
  const place = (i: number) => SPOTS[i]!.at.join();
  const kept = queue.filter(({ at: [corner, edge], setup }) => setup.length && (SPOTS[corner]!.at[1] === 1 ? place(corner) === "1,1,1" : SPOTS[edge]!.at[1] < 1 || (place(edge) === "0,1,1" && SPOTS[edge]!.face === "F") || (place(edge) === "1,1,0" && SPOTS[edge]!.face === "U")));
  return kept.map(({ at }) => {
    const solve = pairUp(at, start);
    return { solve, setup: [...solve].reverse().map((step) => [...step].reverse().map((m) => (m.endsWith("2") ? m : m.endsWith("'") ? m[0]! : `${m}'`))) };
  });
}
